// Run after npm ci --prefix tokyo-three --ignore-scripts. No public server or uploads.
import {parseArgs} from 'node:util';
import {mkdtemp,readFile,realpath,writeFile} from 'node:fs/promises';
import {extname,join,resolve,sep} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {openBrowser} from '../tokyo-three/src/browser.mjs';

const {values:opt}=parseArgs({options:{
  source:{type:'boolean'}, live:{type:'boolean'}, grade:{type:'string',default:'2'}
}});
if (!/^[0-3]$/.test(opt.grade)) throw Error('--grade 取 0、1、2 或 3');
const root=await realpath(resolve(import.meta.dirname,'../street'));
const out=await mkdtemp(join(tmpdir(),'afterrain-street-'));
const origin='https://street.invalid';
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript',
  '.glsl':'text/plain','.bin':'application/octet-stream','.jpg':'image/jpeg'};
const seed=184037,errors=[],readShaders=new Set();
console.log('结果目录',out);
const browser=await openBrowser();
try {
  const page=await browser.newPage({viewport:{width:960,height:540},deviceScaleFactor:1,
    serviceWorkers:'block'});
  page.on('pageerror',err=>errors.push(err.message));
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())});
  page.on('requestfailed',req=>errors.push('加载失败 '+req.url()));
  page.on('response',res=>{if(res.status()>=400)errors.push(res.status()+' '+res.url())});
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin)return route.abort();
    try{
      const path=await realpath(resolve(root,url.pathname.slice(1)||'index.html'));
      const ext=extname(path);
      if(!path.startsWith(root+sep)||!types[ext])return route.abort();
      if(ext==='.glsl')readShaders.add(path);
      return route.fulfill({contentType:types[ext],body:await readFile(path)});
    }catch{
      return route.fulfill({status:404,body:'Missing local file'});
    }
  });
  await page.addInitScript(grade=>{
    localStorage.setItem('afterrain.quality.v1',grade);
    localStorage.setItem('afterrain.traffic.v1','5');
  },opt.grade);
  const mode=opt.live?'live':'still';
  await page.goto(origin+'/?review='+mode+'&seed='+seed+(opt.source?'&shaders=source':''));
  await page.waitForFunction(()=>window.review||window.failure,null,{timeout:120000});
  if(errors.length)throw Error(errors.join('\n'));
  if(readShaders.size!==(opt.source?14:0))throw Error('GLSL 加载路径与请求不符');
  const report=await page.evaluate(()=>({
    gpu:review.gpu,loadMs:Math.round(review.elapsed),grade:review.world.grade,
    density:review.world.anim.flow.density,seed:review.d.seed,
    cameras:review.d.stage.cameras,canvas:[review.world.width,review.world.height],
    main:[review.world.frame.width,review.world.frame.height],
    mirror:[review.world.mirror.width,review.world.mirror.height]
  }));
  Object.assign(report,{browser:browser.version(),mode,source:!!opt.source});
  if(report.grade!==+opt.grade||report.density!==5||report.seed!==seed)throw Error('场景参数不符');

  if (!opt.live) {
    const hashes=new Set();
    report.shots=[];
    async function shot(i,rain,edge=false) {
      const {data,stats}=await page.evaluate(({i,rain,edge})=>{
        const pose=edge?{x:10,z:10,yaw:-80,pitch:-40,zoom:.1}:null;
        const data=review.shot(i,6,rain,pose,{tracks:[5,5]});
        return {data,stats:{...review.world.last,pose:{...review.view.current}}};
      },{i,rain,edge});
      const png=Buffer.from(data,'base64');
      const sha=createHash('sha256').update(png).digest('hex');
      const name=(edge?'portrait-':'')+i+(rain?'-rain':'-after')+'.png';
      if(png.toString('ascii',1,4)!=='PNG'||png.readUInt32BE(16)!==stats.w||
        png.readUInt32BE(20)!==stats.h||!stats.triangles||hashes.has(sha))throw Error('请复核 '+name);
      hashes.add(sha);
      await writeFile(join(out,name),png,{flag:'wx'});
      report.shots.push({name,...stats,sha});
    }
    for(let i=0;i<10;i++)for(const rain of [0,1])await shot(i,rain);
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(()=>review.resize());
    for(const i of [2,7])await shot(i,1,true);
    console.log('已输出',report.shots.length,'个视角与天气样本，需人工复核构图和遮挡');
  } else {
    // Keep frame readbacks and PNG encoding out of timing samples.
    await page.evaluate(async()=>{
      await review.controls.select(3,true);
      review.t.wet=true;
      review.wake();
    });
    await page.waitForFunction(()=>review.t.rain>=.999,null,{timeout:30000});
    await page.evaluate(()=>{
      review.t.auto=false;
      review.t.services=[0,1].map(id=>({age:1,id:80+id,auto:false,together:true}));
      review.metrics.frames.length=0;
      review.wake();
    });
    const sample=()=>page.evaluate(()=>({
      time:review.t.seconds,x:review.view.current.x,
      ages:review.t.services.map(train=>train?.age)
    }));
    report.motion=[await sample()];
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(1550);
    await page.keyboard.up('KeyD');
    report.motion.push(await sample());
    await page.keyboard.down('KeyA');
    await page.waitForTimeout(2600);
    await page.keyboard.up('KeyA');
    report.motion.push(await sample());
    const [start,right,left]=report.motion;
    if(!(right.x>start.x && left.x<right.x && left.ages.every((age,i)=>age>start.ages[i])))
      throw Error('没有观察到同步的相机移动和双向列车推进');
    await page.waitForTimeout(1000);
    const frames=await page.evaluate(()=>review.metrics.frames);
    const ms=frames.map(row=>row[1]).sort((a,b)=>a-b);
    if(ms.length<2||frames.some(f=>f[3]!==3||f[4]<.999||f[5]!==+opt.grade))throw Error('帧样本不足或场景状态发生变化');
    const pct=p=>+ms[Math.ceil(ms.length*p)-1].toFixed(2);
    report.intervals={count:ms.length,medianMs:pct(.5),p95Ms:pct(.95),maxMs:pct(1),
      over33ms:ms.filter(t=>t>1000/30).length};
    report.frames=frames;
    console.log(report.gpu,report.intervals);
  }
  if(errors.length)throw Error(errors.join('\n'));
  await writeFile(join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  console.log('OK',join(out,'report.json'));
} finally {
  await browser.close();
}
