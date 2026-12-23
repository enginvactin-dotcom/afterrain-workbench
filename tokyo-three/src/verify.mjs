// 两条绘制路径在同一浏览器中对照，避免把显卡或跨平台差异算成缓存错误。
export async function verify(page,all) {
  return page.evaluate(all=>{
    const {canvas,engine,shot}=window.tt;
    const gl=canvas.getContext('webgl2');
    function read(i,cache) {
      const stats=engine.renderFrame(i,{cache});
      const pixels=new Uint8Array(canvas.width*canvas.height*4);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      if(gl.getError()!==gl.NO_ERROR) throw Error('GPU 读回失败');
      return {stats,pixels};
    }
    function diff(a,b) {
      let sum=0,peak=0,changed=0;
      for(let i=0;i<a.pixels.length;i+=4) {
        let high=0;
        for(let k=i;k<i+3;k++) {
          const e=Math.abs(a.pixels[k]-b.pixels[k]);
          high=Math.max(high,e);
          sum+=e;
        }
        if(high>2) changed++;
        peak=Math.max(peak,high);
      }
      return {mae:sum/(canvas.width*canvas.height*3),peak,changed};
    }
    const n=shot.frames;
    const indices=all?Array.from({length:n},(_,i)=>i):[...new Set([0,Math.floor(n/3),Math.floor(n/2),n-1])];
    const first=read(0,true);
    if (!first.stats.rebuild) throw Error('静态层未初始化');
    let lit=0;
    for(let j=0;j<first.pixels.length;j+=4)
      if(first.pixels[j]+first.pixels[j+1]+first.pixels[j+2]>12) lit++;
    if(!lit) throw Error('空画面');
    let cached,direct,maxMAE=0,maxDelta=0,maxChanged=0;
    for (const i of indices) {
      const a=read(i,true), b=read(i,false);
      const d=diff(a,b);
      if(i===0) {cached=a.stats; direct=b.stats;}
      maxMAE=Math.max(d.mae,maxMAE);
      maxDelta=Math.max(d.peak,maxDelta);
      maxChanged=Math.max(d.changed,maxChanged);
      if(d.mae>.10||d.changed>canvas.width*canvas.height*.001)
        throw Error('缓存对照异常，帧 '+i+' '+JSON.stringify(d));
    }
    const seek=diff(first,read(0,true));
    if(seek.peak>1) throw Error('跳帧复现失败 '+JSON.stringify(seek));
    engine.invalidate();
    const reset=read(0,true);
    if(!reset.stats.rebuild||diff(reset,first).peak>1) throw Error('重建缓存后画面不一致');
    return {compared:indices.length,maxMAE,maxDelta,maxChanged,seek,cached,direct};
  },all);
}
