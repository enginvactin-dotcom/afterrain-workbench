import * as T from 'three';

// Each bit represents the entire travel rectangle of a physical station.
// The low ten bits are for the eye, the next ten for the mirrored eye.
// Never use a different camera's result for probes, shadows or new lenses.
export function viewBit(d,view,camera,pass){
  if(pass>1)return 0;
  const v=d.occlusion.volumes[view.index];
  if(!v)return 0;
  const p=camera.matrixWorld.elements;
  const x=p[12]-v[0],z=p[14]-v[2];
  if(Math.abs(p[13]-(pass?-v[1]:v[1]))>.0001||
     Math.abs(x*v[3]-z*v[4])>v[5]||Math.abs(x*v[4]+z*v[3])>v[6])return 0;
  return 1<<(view.index+10*pass);
}
export function visibleCar(d,car,bit){
  if(!bit||car.route==='turn')return true;
  const x=car.center.x,z=-car.center.z;
  const j=car.route==='far'||car.route==='lane'?
    1170+(car.route==='far'?489:0)+Math.floor(x)+244:
    (x>0?585:0)+Math.floor(z)+255;
  return (d.visibility[d.occlusion.carOffset+j]&bit)!==0;
}

// Original 72-triangle leaf. Retain the two tips, both perimeter edges,
// the folded midrib and the original normals/lighting at every kept vertex.
function leaf(rows){
  const t=[],a=1+rows[0]*5;
  t.push(0,a,a+2,0,a+2,a+4);
  let last=a;
  for(const row of rows.slice(1)){
    const b=1+row*5;
    for(let k=0;k<4;k+=2)t.push(last+k,b+k,b+k+2,last+k,b+k+2,last+k+2);
    last=b;
  }
  t.push(last,46,last+2,last+2,46,last+4);
  return t;
}
// Match complete source topologies, never partial leaves on cell borders.
const leaf16=[0,1,2,0,2,3,1,4,5,1,5,2,2,5,6,2,6,3,4,7,8,4,8,5,
  5,8,9,5,9,6,7,10,11,7,11,8,8,11,12,8,12,9,10,13,11,11,13,12];
const mid16=[0,1,2,0,2,3,1,10,11,1,11,2,2,11,12,2,12,3,10,13,11,11,13,12];
const low16=[0,1,3,1,4,6,1,6,3,4,10,12,4,12,6,10,13,12];
const blade=[0,1,2,1,3,2,0,2,3,0,3,4],flat=[0,1,3,0,3,4];
function stem(step){
  let a=[0,1,4,6];const result=[];
  for(let j=step;j<=8;j+=step){
    const i=j*4;
    const b=j===1?[3,2,5,7]:[i+1,i,i+2,i+3];
    for(let k=0;k<4;k++){
      const n=(k+1)%4;
      result.push(a[k],a[n],b[n],a[k],b[n],b[k]);
    }
    a=b;
  }
  return result;
}
const patterns=[null,[null,leaf([0,2,4,6,8]),leaf([1,4,7])],
 [leaf16,mid16,low16],[blade,flat,flat],[stem(1),stem(2),stem(4)]];
const lengths=[0,72,16,4,64];
function leafFaces(g,cells){
  if(!cells)return null;
  const ids=g.index.array,labels=(g.attributes.label??g.attributes.uv).array;
  let first=0,found=0;
  const marks=new Uint8Array(ids.length/3);
  for(const cell of cells){
    const end=first+cell.count;
    for(let j=first;j+12<=end;j+=3){
      const a=ids[j],tag=labels[2*a];
      if(ids[j+1]!==a+1||ids[j+2]!==a+2)continue;
      const vein=tag>=119&&tag<=126;
      const kind=vein?(ids[j+11]===a+5?1:2):tag>=413&&tag<=428?3:tag===241?4:0;
      if(!kind)continue;
      const n=lengths[kind]*3;
      if(j+n>end)continue;
      let complete=true;
      if(kind===1){
        if(ids[j+206]!==a+42||ids[j+214]!==a+46||ids[j+215]!==a+45)continue;
        for(let k=j;k<j+n;k++)if(ids[k]<a||ids[k]>a+46){complete=false;break}
      }else{
        const shape=patterns[kind][0];
        for(let k=0;k<n;k++)if(ids[j+k]!==a+shape[k]){complete=false;break}
      }
      if(!complete)continue;
      marks[j/3]=kind;found++;j+=n-3;
    }
    first=end;
  }
  return found?marks:null;
}

export function preparePlants(part){
  const full=part.geometry;
  const marks=leafFaces(full,[{count:full.index.count}]);
  if(!marks)return;
  const bank={};
  compact({full,marks},bank,1,1);
  part.foliage=[full,bank.geometry];
}

// Keep one reusable index buffer per pass. On camera movement only the
// frustum is retested. Rebuild the subset on a change of station or detail,
// never upload an entire mesh again. Preserve source triangle order.
export function prepareSubset(d,mesh){
  const g=mesh.geometry,q=mesh.userData;
  const span=d.occlusion.parts[q.key];
  const marks=q.group==='flora'?leafFaces(g,mesh.subranges):null;
  if(!span&&!marks)return;
  if(span&&span[1]*3!==g.index.count)throw Error('分区与模型不匹配 '+q.key);
  const flags=span?d.visibility.subarray(span[0],span[0]+span[1]):null;
  const s=mesh.subset={full:g,flags,marks,cells:mesh.subranges,banks:[]};
  if(d.occlusion.reduced[q.key]){
    const [offset,n,bytes]=d.indexLayout[q.key][0];
    const [first,count]=d.occlusion.parts['reduced/'+q.key];
    if(count*3!==n)throw Error('建筑细节数据不匹配 '+q.key);
    const full=new T.BufferGeometry(),ArrayType=bytes===2?Uint16Array:Uint32Array;
    for(const [name,a] of Object.entries(g.attributes))full.setAttribute(name,a);
    full.boundingBox=g.boundingBox;full.boundingSphere=g.boundingSphere;
    full.setIndex(new T.BufferAttribute(new ArrayType(d.indexPool,offset,n),1));
    const cells=d.occlusion.reduced[q.key].map(([count,x,y,z,a,b,c])=>({
      count,bounds:new T.Box3(new T.Vector3(x/256,y/256,z/256),new T.Vector3(a/256,b/256,c/256))
    }));
    s.reduced={full,flags:d.visibility.subarray(first,first+count),cells};
  }
}

// The mirror needs enough room for the largest single station only.
// A partially visible leaf may be kept whole by a lower detail level.
// Count its original triangles together to bound every possible index list.
function mirrorCapacity(s){
  if(!s)return 0;
  const {flags,marks}=s;
  if(!flags)return s.full.index.count;
  const sizes=new Uint32Array(10);
  let shared=0;
  for(let i=0;i<flags.length;){
    const count=marks&&marks[i]?lengths[marks[i]]:1;
    let bits=flags[i]>>>10;
    for(let j=1;j<count;j++)bits|=flags[i+j]>>>10;
    if(bits===1023)shared+=count;
    else while(bits){
      const k=31-Math.clz32(bits);
      sizes[k]+=count;
      bits^=1<<k;
    }
    i+=count;
  }
  return 3*(shared+Math.max(...sizes));
}

function compact(s,bank,bit,lod){
  const {index}=s.full,src=index.array;
  if(!bank.geometry){
    const g=bank.geometry=new T.BufferGeometry();
    g.boundingBox=s.full.boundingBox;g.boundingSphere=s.full.boundingSphere;
    for(const [name,a] of Object.entries(s.full.attributes))g.setAttribute(name,a);
    const ArrayType=bank.ArrayType??src.constructor;
    g.setIndex(new T.BufferAttribute(new ArrayType(bank.limit??src.length),1).setUsage(T.DynamicDrawUsage));
  }
  if(bank.variant!==s){
    bank.variant=s;
    bank.cells=s.cells?.map(c=>({bounds:c.bounds,count:0}));
  }
  const g=bank.geometry,dst=g.index.array,flags=s.flags,marks=lod&&s.marks;
  let start=0,w=0;
  if(!bit){
    // Startup cubemaps borrow the main buffer. The immutable GLB indices
    // stay on the CPU and never require their own full-size GPU allocation.
    dst.set(src);w=src.length;
    if(bank.cells)for(let j=0;j<s.cells.length;j++)bank.cells[j].count=s.cells[j].count;
  }else for(let j=0;j<(s.cells?.length??1);j++){
    const end=s.cells?start+s.cells[j].count/3:src.length/3;
    const before=w;
    for(let face=start;face<end;face++){
      const i=3*face;
      if(marks&&marks[face]&&!(lod===1&&marks[face]===3&&s.cells)){
        const kind=marks[face],length=lengths[kind];
        let keep=!flags;
        if(flags)for(let k=face;k<face+length;k++)if((flags[k]&bit)!==0){keep=true;break}
        if(keep){
          const l=patterns[kind][lod],root=src[i];
          for(let k=0;k<l.length;k++)dst[w++]=root+l[k];
        }
        face+=length-1;
      }else if(!flags||(flags[face]&bit)!==0){
        dst[w++]=src[i];dst[w++]=src[i+1];dst[w++]=src[i+2];
      }
    }
    if(bank.cells)bank.cells[j].count=w-before;
    start=end;
  }
  if(w>dst.length)throw Error('可见面数量超出预留空间');
  g.index.clearUpdateRanges();
  if(w)g.index.addUpdateRange(0,w);
  g.index.needsUpdate=true;
  g.setDrawRange(0,w);
  bank.bit=bit;bank.lod=lod;bank.length=w;
}
export function selectSubset(mesh,bit,pass,grade,center){
  let s=mesh.subset;
  let lod=0;
  if(bit&&grade<3&&s.reduced){
    const distance=s.full.boundingBox.distanceToPoint(center);
    if(pass||grade===0&&distance>6.7||grade===1&&distance>37)s=s.reduced;
  }
  if(bit&&grade<3&&s.marks){
    // Constant for the entire dolly and zoom, so no switching in motion.
    if(!s.center?.equals(center)){
      s.center=center.clone();s.distance=Infinity;
      for(const cell of s.cells)s.distance=Math.min(s.distance,cell.bounds.distanceToPoint(center));
    }
    const distance=s.distance;
    lod=pass?2:distance<(grade===2?8:5)?0:distance<(grade===0?12:25)?1:2;
  }
  // LODs address the same vertices. Only the current LOD's indices are
  // needed, so retain one persistent allocation for each rendering pass.
  const base=mesh.subset,slot=bit?pass:0;
  const bank=base.banks[slot]??={
    ArrayType:base.full.index.array.constructor,
    limit:slot?Math.max(mirrorCapacity(base),mirrorCapacity(base.reduced)):base.full.index.count
  };
  if(!bank.limit)return false;
  if(bank.variant!==s||bank.bit!==bit||bank.lod!==lod)compact(s,bank,bit,lod);
  mesh.geometry=bank.geometry;mesh.subranges=bank.cells;
  return bank.length>0;
}

// Alternate index lists reference the very same GLB vertices. A single
// typed view can serve every instance of a given car body.
export function prepareMotion(d,mesh,cache){
  const q=mesh.userData,key=q.sourceKey??q.key;
  const variants=d.indexLayout[key];
  if(!variants)return;
  const g=mesh.geometry;
  let lists=cache.get(key);
  if(!lists){
    lists=variants.map(([offset,count,size])=>{
      const ArrayType=size===2?Uint16Array:Uint32Array;
      const ids=new ArrayType(d.indexPool,offset,count);
      let combined=ids;
      // The cab's new plate, grille and lettering follow the full body.
      if(q.group==='motors'&&q.slot===0){
        const trim=g.index.array.subarray(q.tri*3);
        combined=new g.index.array.constructor(count+trim.length);
        combined.set(ids);combined.set(trim,count);
      }
      return new T.BufferAttribute(combined,1);
    });
    cache.set(key,lists);
  }
  const label=g.attributes.label.array;
  mesh.motionLevels=[g,...lists.map(index=>{
    const geo=new T.BufferGeometry(),ids=index.array;
    geo.boundingSphere=g.boundingSphere;geo.boundingBox=g.boundingBox;
    // Underframe parts on the same source bone may now belong to different
    // bogies. A triangle is only valid if all three vertices are still rigid.
    if(q.group==='trains')for(let j=0;j<ids.length;j+=3){
      const h=label[ids[j]*2+1];
      if(h!==label[ids[j+1]*2+1]||h!==label[ids[j+2]*2+1])throw Error('车厢细节层跨越了转向架');
    }
    for(const [k,a] of Object.entries(g.attributes))geo.setAttribute(k,a);
    geo.setIndex(index);
    return geo;
  })];
}

export function chooseMotion(mesh,pass,grade,camera,center){
  if(!mesh.motionLevels)return;
  const train=mesh.userData.group==='trains';
  let level=0;
  if(grade<3){
    if(pass===3)level=2;
    else{
      // Select from projected metres. Do not reduce the train on the
      // trackside close-up or the headlights of cars by the camera.
      const p=camera.matrixWorld.elements;
      const distance=Math.hypot(center.x-p[12],center.y-p[13],center.z-p[14])-(train?9:2.5);
      const lens=Math.abs(camera.projectionMatrix.elements[0]);
      const range=distance/Math.max(1,lens*.337);
      const q=grade===2?1:grade===1?.806:.645;
      const first=pass?27:train?105:87;
      const second=pass?68:train?182:152;
      level=range>second*q?2:range>first*q?1:0;
    }
  }
  mesh.geometry=mesh.motionLevels[level];
}
