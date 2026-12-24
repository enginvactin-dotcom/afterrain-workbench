import {existsSync} from 'node:fs';
import {realpath,readFile} from 'node:fs/promises';
import {resolve,dirname,basename,extname,sep} from 'node:path';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright-core';

const root=resolve(import.meta.dirname,'..');
const base='https://tokyo-three.invalid';
const types={'.js':'text/javascript','.wasm':'application/wasm','.frag':'text/plain',
  '.glb':'model/gltf-binary','.gltf':'model/gltf+json','.bin':'application/octet-stream',
  '.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png',
  '.avif':'image/avif','.obj':'text/plain','.mtl':'text/plain','.fbx':'application/octet-stream',
  '.tga':'application/octet-stream','.bmp':'image/bmp'};
const html='<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">'+
  '<script type="importmap">{"imports":{"three":"/three/build/three.module.js",'+
  '"three/addons/":"/three/examples/jsm/"}}</script><canvas></canvas>';

function installedBrowser() {
  const env=process.env;
  const chrome=env.CHROME_PATH || [
    env.ProgramFiles+'/Google/Chrome/Application/chrome.exe',
    env['ProgramFiles(x86)']+'/Microsoft/Edge/Application/msedge.exe',
    env.LOCALAPPDATA+'/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser',
    chromium.executablePath()
  ].find(p=>existsSync(p));
  if (chrome) return chrome;
  console.log('未找到本机浏览器，首次下载 Playwright Chromium…');
  execFileSync(process.execPath,[resolve(root,'node_modules/playwright-core/cli.js'),'install','chromium'],
    {stdio:'inherit',windowsHide:true});
  return chromium.executablePath();
}

// 映射本地文件，既不启动 HTTP 服务，也不把模型发到网络。
async function mount(page,model) {
  const dirs={
    three:await realpath(resolve(root,'node_modules/three')),
    src:await realpath(resolve(root,'src')),
    shaders:await realpath(resolve(root,'shaders')),
    input:await realpath(dirname(model))
  };
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if (url.origin!==base) return route.abort();
    if (url.pathname==='/') return route.fulfill({contentType:'text/html',body:html});
    try {
      const [key,...parts]=decodeURIComponent(url.pathname.slice(1)).split('/');
      if (!Object.hasOwn(dirs,key)) return route.abort();
      const path=await realpath(resolve(dirs[key],...parts));
      const ext=extname(path).toLowerCase();
      if (!path.startsWith(dirs[key]+sep)||!types[ext]||
          (key==='input' && ['.js','.wasm','.frag'].includes(ext))) return route.abort();
      return route.fulfill({body:await readFile(path),contentType:types[ext]});
    } catch {
      return route.fulfill({status:404,body:'Missing local asset'});
    }
  });
  return '/input/'+encodeURIComponent(basename(model));
}

export function openBrowser() {
  return chromium.launch({executablePath:installedBrowser(),headless:true,
    chromiumSandbox:true,args:['--enable-gpu','--disable-background-networking']});
}

export async function withBrowser(model,options,run) {
  const browser=await openBrowser();
  try {
    const page=await browser.newPage({serviceWorkers:'block'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
    page.on('response',r=>{if(r.status()>=400) errors.push(r.url()+' HTTP '+r.status());});
    page.on('requestfailed',r=>errors.push('读取失败 '+r.url()));
    const url=await mount(page,model);
    await page.goto(base+'/');
    const meta=await page.evaluate(async opts=>{
      const {loadShot}=await import('/src/model.js');
      const {createRenderer}=await import('/src/renderer.js');
      const canvas=document.querySelector('canvas');
      const shot=await loadShot(opts);
      const engine=await createRenderer(canvas,shot,opts);
      const gl=canvas.getContext('webgl2');
      const debug=gl.getExtension('WEBGL_debug_renderer_info');
      const gpu=debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : 'WebGL 2';
      window.tt={canvas,shot,engine};
      return {...shot.meta,gpu};
    },{...options,url,ext:extname(model).toLowerCase()});
    meta.browser=browser.version();
    const assert=()=>{if(errors.length) throw Error(errors.join('\n'));};
    assert();
    console.log(meta);
    const result=await run(page,meta,assert);
    assert();
    return result;
  } finally {
    await browser.close();
  }
}

export async function framePNG(page,i,cache) {
  const {data,stats}=await page.evaluate(({i,cache})=>{
    const stats=tt.engine.renderFrame(i,{cache});
    return {data:tt.canvas.toDataURL('image/png').split(',')[1],stats};
  },{i,cache});
  if (!data?.startsWith('iVBOR')) throw Error('无法读取 PNG');
  return {png:Buffer.from(data,'base64'),stats};
}
