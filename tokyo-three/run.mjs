#!/usr/bin/env node
// 单文件入口。安装仅发生在 tokyo-three 内，模型及渲染帧留在本机。
import {parseArgs} from 'node:util';
import {existsSync,readFileSync,readdirSync} from 'node:fs';
import {writeFile,realpath,mkdir,mkdtemp,rename} from 'node:fs/promises';
import {execFileSync,spawn} from 'node:child_process';
import {once} from 'node:events';
import {resolve,extname,join,basename} from 'node:path';

const root=import.meta.dirname;
const {values:v, positionals:args}=parseArgs({allowPositionals:true,options:{
  help:{type:'boolean',short:'h'},check:{type:'boolean'},all:{type:'boolean'},
  look:{type:'string',default:'rain'},out:{type:'string'},frame:{type:'string'},
  width:{type:'string'},fps:{type:'string'},seconds:{type:'string'},clip:{type:'string'},
  exposure:{type:'string'},yaw:{type:'string'},elevation:{type:'string'},samples:{type:'string'},
  turntable:{type:'boolean'},frames:{type:'boolean'},'auto-camera':{type:'boolean'},
  'no-floor':{type:'boolean'},'no-cache':{type:'boolean'},'no-shadows':{type:'boolean'}
}});
if (v.help) {
  console.log('node run.mjs [模型.glb|.gltf|.blend|.obj|.fbx] [--out 新目录]\n'+
    '默认自动取景并出 PNG，有动画时同时出 MP4。无参数演示仓库内的出租车。\n'+
    '--turntable 旋转展示  --frame 0 仅出指定帧  --frames 保留逐帧 PNG\n'+
    '--look rain|studio  --auto-camera  --yaw=-48  --elevation 14  --exposure 1\n'+
    '--no-floor  --no-shadows  --no-cache  --width 960  --samples 1|2\n'+
    '--clip 0  --seconds 6  --fps 24  --check [--all]');
  process.exit(0);
}
if (args.length>1) throw Error('只接收一个模型，路径含空格时请使用引号');
if (!['rain','studio'].includes(v.look)) throw Error('请选择 --look rain 或 --look studio');
if (v.all && !v.check) throw Error('--all 只配合 --check 使用');
function number(name,fallback,min,max,integer=false) {
  if (v[name]===undefined) return fallback;
  const n=Number(v[name]);
  if (!Number.isFinite(n)||n<min||n>max||(integer&&!Number.isInteger(n)))
    throw Error('--'+name+' 的取值范围为 '+min+' 至 '+max);
  return n;
}
if (Number(process.versions.node.split('.')[0])<22) throw Error('需要 Node.js 22 或更高版本');
const input=resolve(args[0]||join(root,'../models/taxi.glb'));
if (!existsSync(input)) throw Error('请提供模型文件，当前找不到 '+input);
let model=await realpath(input);
const ext=extname(model).toLowerCase();
if (!['.blend','.glb','.gltf','.obj','.fbx'].includes(ext)) throw Error('请使用 GLB、glTF、Blender、OBJ 或 FBX');
const width=number('width',960,320,4096,true);
const options={
  width,height:2*Math.round(width*9/32),samples:number('samples',2,1,2,true),
  fps:number('fps',24,1,120),seconds:number('seconds',undefined,.05,3600),
  clip:number('clip',0,0,10000,true),look:v.look,turntable:!!v.turntable,
  exposure:number('exposure',1,.02,32),noFloor:!!v['no-floor'],noShadows:!!v['no-shadows'],
  autoCamera:!!v['auto-camera']||v.yaw!==undefined||v.elevation!==undefined,
  yaw:number('yaw',undefined,-360,360),elevation:number('elevation',undefined,1,89)
};
if (width%2) throw Error('输出宽度应为偶数');
const frame=number('frame',undefined,0,10000000,true);
const dependencies=JSON.parse(readFileSync(join(root,'package.json'),'utf8')).dependencies;
const missing=Object.entries(dependencies).some(([name,version])=>{
  const file=join(root,'node_modules',name,'package.json');
  return !existsSync(file)||JSON.parse(readFileSync(file,'utf8')).version!==version;
});
if (missing) {
  console.log('首次运行，按锁文件安装渲染依赖…');
  const flags=['install','--ignore-scripts','--no-audit','--no-fund'];
  const win=process.platform==='win32';
  execFileSync(win?'cmd.exe':'npm',win?['/d','/c','npm.cmd',...flags]:flags,
    {cwd:root,stdio:'inherit',windowsHide:true});
}
const {withBrowser,framePNG}=await import('./src/browser.mjs');
const {verify}=await import('./src/verify.mjs');
let out;
if (!v.check || ext==='.blend') {
  out=v.out ? resolve(v.out) : await mkdtemp(resolve('TokyoThree-'));
  if (v.out) {
    await mkdir(out,{recursive:true});
    if(readdirSync(out).length) throw Error('输出目录非空，请选择新目录 '+out);
  }
}
if (ext==='.blend') {
  const directory=process.env.ProgramFiles+'/Blender Foundation';
  const installs=existsSync(directory) ? readdirSync(directory).sort().reverse()
    .map(folder=>join(directory,folder,'blender.exe')) : [];
  const blender=process.env.BLENDER_PATH || [...installs,
    '/Applications/Blender.app/Contents/MacOS/Blender','/usr/bin/blender'].find(p=>existsSync(p)) || 'blender';
  const script=join(root,'export_blender.py');
  try {
    if(process.env.BPY_PYTHON) {
      execFileSync(process.env.BPY_PYTHON,['-B',script,'--',model,out],{stdio:'inherit',windowsHide:true});
    } else {
      execFileSync(blender,['--background','--factory-startup','--disable-autoexec',
        '--python-exit-code','1','--python',script,'--',model,out],{stdio:'inherit',windowsHide:true});
    }
  } catch(e) {
    if (e.code==='ENOENT') throw Error('读取 .blend 需要 Blender，设置 BLENDER_PATH 或先导出 GLB');
    throw e;
  }
  const info=JSON.parse(readFileSync(join(out,'scene.json'),'utf8'));
  model=join(out,'scene.glb');
  options.camera=info.camera;
  if (info.camera && !options.autoCamera && !options.turntable) {
    options.height=Math.max(2,2*Math.round(width/info.aspect/2));
    options.shift=info.shift;
  }
  if(!v.fps) options.fps=info.fps;
  if(!v.seconds && !v.fps && !v.turntable) options.frames=info.frames;
}

async function openEncoder(fps) {
  const binary=process.env.FFMPEG_PATH || (await import('@ffmpeg-installer/ffmpeg')).default.path;
  const tmp=join(out,'render.part.mp4');
  const vf='format=gbrp16le,zscale=primariesin=709:transferin=iec61966-2-1:matrixin=gbr:'+
    'rangein=full:primaries=709:transfer=709:matrix=709:range=limited,format=yuv420p';
  const child=spawn(binary,['-loglevel','error','-n','-f','image2pipe','-framerate',String(fps),
    '-vcodec','png','-i','pipe:0','-vf',vf,'-c:v','libx264','-crf','16','-pix_fmt','yuv420p',
    '-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-movflags','+faststart',tmp],
    {stdio:['pipe','ignore','inherit'],windowsHide:true});
  let failure;
  const done=new Promise(resolve=>{
    child.on('error',e=>{failure=e;resolve(-1);});
    child.stdin.on('error',e=>{failure=e;});
    child.on('close',resolve);
  });
  return {
    async push(bytes) {
      if(failure) throw failure;
      if(!child.stdin.write(bytes)) await Promise.race([once(child.stdin,'drain'),done]);
      if(failure) throw failure;
    },
    async close(commit) {
      child.stdin.end();
      const code=await done;
      if (commit) {
        if (failure) throw failure;
        if (code!==0) throw Error('FFmpeg 退出码 '+code+'，请检查编码器和磁盘空间');
        await rename(tmp,join(out,'render.mp4'));
      }
    }
  };
}

await withBrowser(model,options,async(page,meta,assert)=>{
  if (v.check) {
    console.log(await verify(page,!!v.all));
    assert();
    return;
  }
  if (frame!==undefined && frame>=meta.frames) throw Error('末帧号为 '+(meta.frames-1));
  const movie=frame===undefined && meta.frames>1;
  const poster=frame ?? Math.floor(meta.frames/3);
  const encoder=movie ? await openEncoder(meta.fps) : null;
  if (v.frames) await mkdir(join(out,'frames'));
  const start=performance.now();
  let complete=false, first, representative;
  try {
    for (let i=movie?0:poster; i<(movie?meta.frames:poster+1); i++) {
      const {png,stats}=await framePNG(page,i,!v['no-cache']);
      assert();
      first??=stats;
      if (i===poster) {
        representative=stats;
        await writeFile(join(out,'preview.png'),png,{flag:'wx'});
      }
      if (v.frames) await writeFile(join(out,'frames',String(i).padStart(6,'0')+'.png'),png,{flag:'wx'});
      if (encoder) await encoder.push(png);
      if (movie && (i%24===0||i===meta.frames-1)) console.log(i+1,'/',meta.frames);
    }
    complete=true;
  } finally {
    if (encoder) await encoder.close(complete);
  }
  const log={input:basename(input),...meta,options,cache:!v['no-cache'],poster,first,representative,
    written:movie?meta.frames:1,renderAndEncodeSeconds:(performance.now()-start)/1000};
  await writeFile(join(out,'render.json'),JSON.stringify(log,null,2)+'\n',{flag:'wx'});
  console.log('已输出',out);
});
