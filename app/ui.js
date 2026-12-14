'use strict';
const $=id=>document.getElementById(id);
const all=(css,root=document)=>Array.from(root.querySelectorAll(css));
const paths={
  region:'M8 4H4v4m12-4h4v4M8 20H4v-4m12 4h4v-4M8 8h8v8H8z',
  graph:'M3 3v18h18M5 16l4-5 3 2 4-8 4 4',
  grid:'M3 3h18v18H3zM3 9h18M3 15h18M9 3v18m6 0V3',
  folder:'M2 7V5h8l2 3h10v11H2V7Zm0 4h20',
  shield:'M3 5c4 .2 7-1.5 9-3 2 1.5 5 3.2 9 3v6q0 7-9 11-9-4-9-11ZM8 12l3 3 5-6',
  pattern:'M3 3h18v18H3ZM3 12h18M12 3v18M6 6h3v3H6ZM15 15h3v3h-3Z',
  wipe:'M9 4H4a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5m6 0h5a1 1 0 0 0 1-1V5a1 1 0 0 0-1-1h-5M12 2v20M6 12h2m8 0h2',
  side:'M2 5h8v14H2zM14 5h8v14h-8z',diff:'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1M4 20 20 4M7 16v-5m3 2V8m3 2V6',
  blend:'M12 7a6.5 6.5 0 1 0 0 10m0-10a6.5 6.5 0 1 1 0 10m0-10a6.5 6.5 0 0 0 0 10 6.5 6.5 0 0 0 0-10',
  book:'M2 4h6a4 4 0 0 1 4 4v13a4 4 0 0 0-4-3H2ZM22 4h-6a4 4 0 0 0-4 4v13a4 4 0 0 1 4-3h6Z',
  cube:'M12 2 2.8 7v10L12 22l9.2-5V7ZM3 7l9 5 9-5m-9 5v10M7.4 4.5l9.2 5',
  play:'M6 4 20 12 6 20Z',pause:'M6 4h4v16H6zm8 0h4v16h-4z',
  prev:'M5 5v14m14-14L8 12l11 7z',next:'M19 5v14M5 5l11 7L5 19Z',
  repeat:'M3 11V9a3 3 0 0 1 3-3h14l-4-4m4 4-4 4m5 3v2a3 3 0 0 1-3 3H4l4 4m-4-4 4-4',
  upload:'M4 14v5a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5M12 3v12M7 8l5-5 5 5',
  download:'M4 15v5h16v-5M12 3v12m-5-5 5 5 5-5',mute:'M12 4 6 9H3v6h3l6 5zm4 6 5 5m0-5-5 5',
  sound:'M11 4 6 9H3v6h3l5 5zm4 4a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
  full:'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',small:'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',
  minus:'M5 12h14',plus:'M5 12h14M12 5v14',x:'M6 6l12 12M6 18 18 6',
  switch:'M3 8h16l-4-4m6 12H5l4 4',down:'M6 9l6 6 6-6',right:'M9 6l6 6-6 6',both:'M8 7l-5 5 5 5m8-10 5 5-5 5',
  move:'M3 12h18m-4-4 4 4-4 4M7 8l-4 4 4 4M12 4v16',
  tune:'M3 7h5m4 0h9M3 17h10m4 0h4M8 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0m5 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  help:'M12 2a10 10 0 1 1 0 20 10 10 0 1 1 0-20m-3 7a3 3 0 1 1 4 2.8Q12 12 12 14m0 3v.1',
  bookmark:'M6 3h12v18l-6-4-6 4z',addMark:'M6 3h12v18l-6-4-6 4zM9 10h6m-3-3v6',
  reset:'M3 4v6h6M3 10a9 9 0 1 1 1 7',rotate:'M3 12c0-6 18-6 18 0 0 4-9 5-14 4l3-3m-3 3 3 3M12 3v8',
  mid:'M3 12h4m10 0h4M12 3v4m0 10v4M5 12a7 7 0 1 1 14 0 7 7 0 1 1-14 0'
};
function svg(key){return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="'+(['play','pause'].includes(key)?'currentColor':'none')+'" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.7"><path d="'+paths[key]+'"/></svg>'}
all('[data-ico]').forEach(i=>i.outerHTML=svg(i.dataset.ico));
all('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
all('dialog').forEach(d=>d.addEventListener('click',e=>{
 if(e.target!==d)return;
 const r=d.getBoundingClientRect();
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();
}));
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
const create=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n};
let toastTimer;
function notifyUser(msg){const t=$('toast');t.hidden=false;t.textContent=msg;clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,3800)}
function saveFile(data,filename){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(data);a.download=filename;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),15000)
}
