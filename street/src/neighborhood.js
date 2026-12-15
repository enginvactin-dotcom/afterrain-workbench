import {Frame,randomStream,PI} from './blocks.js';
import {viaduct,alignWires} from './viaduct.js';
import {garden} from './garden.js';
import {station} from './route.js';

const iron=0x52534e,jet=0x282b2b,aluminium=0xa5a29a;
const dark=0x323839, cream=0xc8b89f, rust=0x764534;
const faceColors=[0x8b887e,0x797d82,0xb5ac9c,0xb5aa94,0x77716b,0x958974,0xb7b3a8,0x897763,0x827f79,0xa1a19a,0x8b7c6b];
const shopColors=[0x2b4b41,0x396572,0x9c3320,0x525b65,0x347165,0x786146,0x714542,0x51412d,0x324768,0x3c5147,0xa34637,0x304158,0x904138,0x643421,0x82442e,0x86372a];
const pick=(list,r)=>list[Math.floor(r()*list.length)];
const whole=(n,r)=>Math.floor(n*r());

function roofKit(f,w,d,h,r,fine){
  const dir=r()>.5?1:-1;
  // Keep the stair enclosure of the small west kiosk inside its own roof.
  const small=d<3.5,depth=small?d-.7:3.36;
  const x=dir*(w*.5-(small?2.21:1.81)),z=d*(small?.5:.54);
  f.box(x,z,h+.928,2.715,depth-.18,1.92,pick(faceColors,r),0,0,.825,true);
  f.box(x,z,h+1.96,2.81,depth,.116,iron,4);
  if(r()<.532){
    const px=-x*.77;
    f.box(px,z,h+.35,2.45,1.978,.14,dark,13);
    for(const s of [-1,1]){
      f.box(px+s*.93,z,h+.178,.114,1.735,.47,dark);
      if(fine)f.rod([px+s*.96,z,h+.37],[px-s*.999,z,h+.06],.029,iron);
    }
    f.pole(px,z,h+1.311,1.085,1.926,0xb0afa5,4,0,1.24);
    for(let j=0;j<4;j++)f.pole(px,z,h+.487+j*.584,1.103,.047,0x535c59);
    f.pole(px,z,h+2.321,.436,.178,iron);
    if(fine){
      f.pole(px+1.25,z,h+1.33,.058,2.64,aluminium);
      f.rod([px+1.25,z,h+2.6],[px,z,h+2.6],.053,aluminium);
    }
  }
  if(r()<.73){
    const a=r()*.6+.64,b=h+2.69+a*.78;
    f.pole(x,z,b-.44,.032,2.82,iron);
    f.rod([x-.947,z,b],[x+.936,z,b],.024,jet);
    const n=fine?7:4;
    for(let j=0;j<n;j++){
      const s=x-.865+j*1.66/n;
      f.rod([s,z-.626,b],[s,z+.626,b],.017,iron);
    }
    if(fine)for(let s of [-1,1])f.rod([x,z,b-.471],[x+s*1.67,z+.991,h+.11],.008,iron);
  }
  if(fine&&r()>.36){
    f.box(0,.12,h+.495,w,.038,.043,dark);
    for(let x=-w*.46;x<w*.5;x+=1.12)f.box(x,.12,h+.28,.035,.038,.561,iron);
    f.box(0,.12,h+.281,w,.035,.019,iron);
  }
}
function ac(f,x,d,h){
  f.box(x,d,h,.86,.373,.598,0xb4af9d,4,0,1.13);
  f.box(x-.113,d-.194,h,.496,.021,.495,0x333735,20);
  for(let i=-2;i<=2;i++)f.box(x-.113+.085*i,d-.212,h,.015,.016,.51,0x898a81);
  f.box(x+.309,d-.201,h+.132,.146,.012,.034,0x286368);
  for(const sign of [-1,1])f.box(x+.29*sign,d,h-.347,.062,.439,.066,iron);
  f.rod([x+.364,d-.128,h-.281],[x+.531,d+.053,h-.53],.035,0x797568);
}
function room(f,x,d,h,w,b,lit,r,fine,trim){
  const choice=lit?pick([1,3,4,5,6,7,9,10,11],r):-pick([1,2,5,8,9,11],r);
  const surround=trim||pick([0x443e35,0x484d49,0x4c504f,0x797d7b],r);
  f.box(x,d,h,w+.093,.17,b+.12,surround,13,0,.82);
  f.box(x,d-.097,h,w,.032,b,0x394549,11,choice,lit?1.04:.697);
  if(!fine)return;
  f.box(x,d-.126,h,.044,.047,b,surround);
  if(w>2.241)for(let s of [-1,1])f.box(x+s*w*.25,d-.126,h,.031,.051,b,surround);
  f.box(x,d-.076,h-b*.5-.06,w+.223,.26,.076,aluminium,0,0,.791);
  f.box(x,d-.118,h+b*.247,w,.047,.038,surround);
  if(!lit&&r()<.27)f.box(x,d-.155,h+b*.325,w+.02,.079,b*.352,0x777367,1);
}
function balcony(f,x,h,w,r,fine){
  const rail=pick([0x516866,0x393936,0x5a5751,0x887464],r);
  const depth=.97+.132*r();
  f.box(x,-depth*.5,h,w,depth+.08,.186,0x907f69,0,0,.861,true);
  f.box(x,-depth,h+.503,w,.094,1.01,rail,r()<.54?4:20,0,.89);
  f.box(x,-depth,h+1.051,w+.069,.078,.058,0x969992);
  if(fine){
    f.box(x,-depth,h+.76,w+.008,.123,.038,jet);
    for(let s of [-1,1]){
      f.box(x+s*w*.494,-depth*.49,h+.471,.074,depth,.956,rail,4);
      f.box(x+s*w*.494,-depth*.49,h+1.046,.062,depth,.058,aluminium);
    }
    for(let curr=-w*.49;curr<=w*.501;curr+=.37)f.box(x+curr,-depth-.051,h+.511,.035,.039,1.036,dark);
    if(r()<.42){
      f.box(x,-.673,h+2.182,w*.876,.031,.025,aluminium);
      for(let n=0;n<3;n++)f.box(x-.785+.583*n,-.68,h+1.843,.475,.057,.682,pick([0x777f7b,0x96816a,0x37444d,0x777060],r),9,0,.762);
    }
  }
}
function vending(f,x,d,col,r){
  f.box(x,d,1.049,.99,.692,1.882,col,4);
  f.box(x,d-.352,1.372,.875,.036,.889,0xdddaba,17,0,.912);
  for(let i=0;i<4;i++)f.box(x,d-.378,.99+.229*i,.873,.036,.028,0xebe6dc,16,1.34);
  f.box(x,d-.364,.48,.609,.046,.194,jet);
  f.box(x+.264,d-.365,.79,.242,.039,.183,dark,13);
  f.box(x+.258,d-.398,.856,.163,.022,.033,0xc4ffc9,16,1.55);
  f.box(x-.139,d-.366,.776,.475,.031,.151,0x997555,12,47,.568);
  f.box(x,d,.134,1.112,.741,.192,dark,7);
  for(const s of [-1,1]){
    const side=f.at(x+s*.493,d,s*PI*.5);
    side.box(0,-.01,.976,.596,.032,1.441,0x989c97,4);
    side.box(0,-.027,1.296,.54,.021,.218,0xc5cec7,12,51,.836);
    side.box(0,-.023,.542,.488,.021,.172,0xb9b8b2,20);
    side.box(.222,-.041,.941,.051,.031,.168,0x55524c,13);
    side.box(.221,-.055,.979,.031,.029,.031,0xffbe62,16,1.287);
    side.box(0,-.018,1.757,.661,.024,.044,0xbb5339,4);
    side.box(0,-.018,1.809,.661,.024,.033,0xc5c3bb,4);
  }
}
function fascia(f,x,d,h,w,b,tag,brightness,side=false){
  f.box(x,d,h,w+.072,.221,b+.073,dark);
  f.box(x,d-.124,h,w,.045,b,0xfff2de,12,tag,brightness);
  if(side)f.box(x,d+.124,h,w,.045,b,0xfff2de,12,tag,brightness);
}
function flowers(f,w){
  const x=-w*.248;
  f.box(x,-.684,.539,2.08,.572,.089,0x91583a,6);
  f.box(x,-.697,.221,2.042,.516,.057,0x623e2b,6);
  for(const s of [-1,1])for(const b of [-1,1])
    f.box(x+s*.909,-.702+b*.215,.331,.047,.046,.49,0x333d3a);
  f.box(x,-.985,.495,1.186,.052,.306,0xb0b5ba,12,62,.427);
  f.hydrangea(x-.673,-.724,.583,.663,.025,0xe1eaff);
  f.hydrangea(x+.002,-.697,.583,.807,1.332,0xffb59a);
  f.hydrangea(x+.681,-.707,.583,.611,3.992,0xefaac8);
  f.hydrangea(x-1.584,-.861,.114,1.014,4.518,0xb9cffa);
  for(let j=0;j<3;j++){
    const px=x+(j-1)*.657;
    f.pole(px,-.936,2.267,.012,.194,jet);
    f.pole(px,-.936,2.185,.063,.121,0x85857b,4);
    f.pole(px,-.936,2.114,.048,.03,0xffdda9,16,4.116);
  }
}
function shop(f,w,r,number,fine){
  const l=number%16,col=shopColors[l],type=l%4;
  const brightness=[.656,.916,1.081,.522,.51,.61,.731,.698][l%8];
  const beam=type===1?0xd2ede8:type===2?0xffb462:0xffdda4;
  f.box(0,-.069,1.54,w-.215,.183,2.846,0x302f2b,6);
  const width=w-.92;
  const shutter=number===19||number===20||number===23;
  if(shutter){
    f.box(0,-.2,1.275,width,.122,2.236,0x9c998d,1);
    f.box(0,-.281,.165,width,.064,.074,jet);
  }else{
    const cols=Math.max(2,Math.floor(width/1.45)),size=width/cols;
    for(let j=0;j<cols;j++){
      const x=(j+.5-cols*.5)*size;
      f.box(x,-.23,1.34,size-.08,.116,2.173,0x3a4349,11,pick([3,4,7,10,11],r),brightness*1.133);
      f.box(x,-.298,1.847,size,.043,.088,0x654831,6);
      if(type===2||type===0)f.box(x,-.31,.664,size-.045,.039,.813,0x64452c,6);
      if(type===1&&j%2===1)f.box(x,-.31,1.121,size-.15,.031,.805,cream,17,0,.577);
      if(fine&&j===0){
        const poster=whole(6,r);
        if(l!==6&&l!==3)f.box(x,-.324,1.471,.56,.022,.717,cream,18,l===0?2:poster,1.46);
        if(l===3)f.box(x,-.324,1.514,.837,.023,.264,cream,12,60,.476);
      }
    }
    if(fine){
      for(let j=0;j<=cols;j++)f.box((j-cols*.5)*size,-.298,1.346,.062,.12,2.25,jet);
      f.box(-width*.35,-.392,1.06,.034,.082,.55,aluminium);
      const entry=f.at(-size*.5,-.364);
      for(const p of [-.458,.458]){
        entry.box(p*size,0,1.334,.051,.088,2.189,0x846848,6);
        entry.box(0,0,1.334+p*2.334,size*.96,.072,.071,0x684830,6);
      }
      entry.box(size*.33,-.079,1.197,.036,.041,.414,0xc2b794,4);
      for(const h of [1.025,1.381])entry.box(size*.33,-.035,h,.028,.086,.04,iron);
      entry.box(-size*.22,-.062,1.462,.136,.027,.382,cream,12,36,.312);
      entry.box(0,0,.247,size,.21,.065,0xc0b9aa,4);
      f.box(0,-.49,.159,w-.732,.547,.113,0x8a887b,10);
    }
  }
  fascia(f,0,-.238,2.803,w-.616,.661,l,brightness*(shutter?.419:1));
  f.box(0,-.486,2.477,w-.089,.934,.123,col,type===2?6:4,0,1,true,.128);
  f.box(0,-.934,2.367,w-.081,.104,.202,col,4);
  if(!shutter)f.box(0,-.771,2.321,w-.763,.053,.039,beam,16,2.017);
  if(fine&&!shutter){
    const s=r()<.5?-1:1;
    if(l===6)flowers(f,w);
    else if(type===2){
      for(let i=0;i<4;i++){
        const x=.654*(i-1.5);
        f.pole(x,-.846,2.229,.011,.33,jet);
        f.pole(x,-.846,2.008,.127,.367,i%3?0xff481c:0xffc269,16,2.163);
        for(const b of [-.185,.185])f.pole(x,-.846,2.008+b,.089,.047,jet);
      }
    }
    if(number%3!==0||number<4){
      const side=f.at((w*.5-.235)*s,-.691,Math.PI*.5);
      side.box(0,.014,4.592,.529,.202,2.213,iron,4);
      fascia(side,0,0,4.592,.555,2.289,l+20,brightness*1.272,true);
      for(let y of [3.814,5.312])f.box((w*.5-.235)*s,-.248,y,.061,.62,.064,jet);
    }
    if(type===1||type===3)vending(f,-s*(w*.5-.607),-.703,type===1?0xb73823:0xc8c6b9,r);
    if(l!==6&&(type===0||type===2)){
      const board=f.at(-s*(w*.5-.659),-1.137,.181*s);
      board.box(0,0,.743,.574,.113,1.141,0x4c3928,6);
      board.box(0,-.061,.771,.483,.025,.881,cream,18,l===0?2:type===0?1:3,1.293);
      for(const x of [-.218,.218])board.box(x,.161,.622,.044,.044,1.092,iron,13,0,1,.354);
    }
  }
}
function house(f,w,d,floors,r,options={}){
  const {store=-1,style=0,fine=false,side=0,shade=null,fence=false}=options;
  const color=shade||pick(faceColors,r);
  const mat=style===2?5:style===3?6:style===4?9:style===5?3:0;
  const facade=mat===5?0xa77760:mat===6?0x856047:color;
  const H=floors*3.057+.231;
  f.site.stats.buildings++;
  f.box(0,d*.5,H*.5-.035,w,d,H+.07,facade,mat,0,.921,true);
  f.box(0,d*.47,.398,w+.133,d+.236,.706,0x767166,0,0,.68);
  f.box(0,d*.48,H+.165,w+.337,d+.517,.296,dark,0,0,.86,true);
  f.box(0,d*.49,H+.268,w+.458,d+.537,.086,0x928a7a,4);
  const rooms=Math.max(2,Math.round(w/3.61)),bay=w/rooms;
  const bal=style===1||style===4;
  const windows=store>=0?1:0;
  const spacing=bal?2.132:1.63;
  for(let floor=windows;floor<floors;floor++){
    const h=.171+floor*3.057;
    for(let col=0;col<rooms;col++){
      const x=(col+.5-rooms*.5)*bay;
      const on=r()<(floors<4?.371:.255);
      room(f,x,-.039,h+1.532,Math.min(bay-.388,spacing*r()*.296+spacing),bal?1.946:1.597,on,r,fine);
    }
    if(bal&&floor)balcony(f,0,h+.036,w-.193,r,fine);
    else if(style!==2)f.box(0,-.14,h+2.651,w+.022,.404,.118,style===3?dark:color,4,0,.801);
    if(fine&&r()>.66&&!bal)ac(f,bay*.5-w*.5,-.327,h+.362);
  }
  if(store>=0)shop(f,w,r,store,fine);
  else{
    const door=f.at(w*.5-.899,-.281);
    door.box(0,0,1.247,1.153,.259,2.143,0x544435,6);
    door.box(0,-.139,1.586,.85,.033,1.161,0x36454d,11,r()<.56?7:-3);
    door.box(0,-.394,2.518,1.6,1.117,.125,dark,13,0,1,true,.144);
    door.box(.66,-.116,2.177,.215,.177,.201,0xffd29b,16,3.26);
    if(fence){
      f.box(-1.1,-1.247,.666,w-2.164,.194,1.151,0x847e72,10,0,.935);
      f.box(-1.1,-1.247,1.254,w-2.094,.273,.097,dark);
      for(let x=-w*.46;x<w*.5-1.99;x+=1.014)f.box(x,-1.247,.692,.376,.241,1.19,0x857d6f,0);
    }
  }
  if(side){
    const back=f.at(side*(w*.5+.014),d*.5,side*PI*.5);
    for(let k=0;k<floors;k++){
      const h=k*3.057;
      const steps=Math.max(1,Math.floor(d/3.16));
      for(let j=0;j<steps;j++){
        const x=(j+.5-steps*.5)*d/steps;
        if(j===0&&fine&&store!==-1)ac(back,x,-.181,h+1.89);
        else if(r()>.212)room(back,x,-.072,h+1.699,1.364,1.35,r()>.728,r,fine);
      }
      back.box(0,-.073,h+2.52,d,.18,.109,iron,13);
    }
    if(fine)back.pole(d*.5-.3,-.123,H*.5,.056,H,iron);
    if(fine&&(store===19||store===20)){
      const photo=store===19;
      const door=back.at(-side*(.5*d-1.123),-.106);
      const tone=photo?0x315471:0x585b51;
      door.box(0,-.034,1.216,1.294,.179,2.213,0x383b38,4);
      door.box(0,-.142,1.223,1.128,.117,2.104,tone,4,0,1.68);
      door.box(0,-.218,1.519,1.015,.067,1.381,0x516576,11,photo?4:-6,photo?.384:.623);
      for(let s of [-1,1])door.box(s*.53,-.229,1.216,.058,.087,2.167,0x939587,4);
      door.box(.427,-.28,1.061,.039,.11,.346,aluminium);
      door.box(0,-.256,.331,.995,.044,.276,0x6e7777,20);
      door.box(0,-.217,.149,1.41,.604,.143,0x928675,0,0,1.155);
      door.box(0,-.316,2.616,1.611,.841,.093,tone,4,0,.944,true,.116);
      door.box(.004,-.626,2.477,1.394,.215,.044,photo?0xffddac:0xfcedcd,16,1.97);
      door.box(0,-.286,1.44,.624,.021,.18,0xcebea3,12,photo?60:63,photo?.237:.154);
      door.box(-side*.827,-.103,1.412,.254,.178,.436,0x74786e,4);
      door.box(-side*.826,-.202,1.516,.166,.055,.133,0x464a44,20);
      door.pole(-side*.827,-.13,2.963,.024,2.647,aluminium,4);
      door.pole(side*.706,-.167,1.151,.023,1.983,0x6e6858,4);
      if(photo){
        door.box(side*1.579,-.204,1.316,1.021,.149,.967,0x5f6764,6);
        door.box(side*1.575,-.29,1.684,.929,.043,.177,cream,12,57,.272);
        for(let j=0;j<3;j++)door.box(side*1.57+(j-1)*.293,-.318,1.227,.257,.043,.481,cream,18,2+j,.697);
      }
    }
    if(fine&&store===19)fascia(back,.5*d-1.352,-.209,3.041,2.272,.564,3,.78);
    else if(fine&&store!==-1)fascia(back,d*.23,-.201,2.638,2.711,.671,store%16,.78);
  }
  if(fine){
    for(let s of [-1,1]){
      f.pole(s*(w*.5-.1),-.146,H*.5,.063,H,iron,4);
      for(let j=0;j<floors;j++)f.pole(s*(w*.5-.1),-.146,j*3.057+1.453,.078,.076,jet);
    }
    if(style===2||style===3){
      f.box(0,-.321,H-.238,w+.136,.998,.227,dark,14,0,1,true,.23);
      f.box(0,-.781,H-.375,w+.17,.091,.11,dark,4);
    }
  }
  roofKit(f,w,d,H+.313,r,fine);
}

// A service stair, intermediate galleries and a small communications
// aerial on the eastern skyline. The mast is seen from both sides.
function aerial(f,base){
  const height=24.6;
  const color=j=>j%4<2?0xb85834:0xddd1b9;
  const pt=(j,k)=>{
    const a=k*PI/2+.267;
    const rad=2.871*(1.-.849*j/10.)**1.54+.235;
    return [Math.cos(a)*rad,Math.sin(a)*rad,base+j*height/10];
  };
  for(let j=0;j<10;j++){
    const col=color(j);
    for(let i=0;i<4;i++){
      f.rod(pt(j,i),pt(j+1,i),.105-j*.004,col);
      f.rod(pt(j,i),pt(j,i+1),.076,col);
      f.rod(pt(j,i),pt(j+1,i+1),.048,col);
      if(j<5)f.rod(pt(j+1,i),pt(j,i+1),.039,col);
    }
    if(j===4||j===7||j===9){
      let width=j===4?4.549:3.102;
      f.box(0,0,base+height*j/10,width,width,.289,0x7e7771,4);
      for(let s of [-1,1]){
        f.box(s*.38*width,0,base+.901+height*j/10,.227,.392,1.685,0xb9b4a2,13);
        f.pole(s*.467*width,0,base+.269+height*j/10,.148,.26,0xff4537,16,5.179);
      }
    }
  }
  f.pole(0,0,base+height+2.829,.184,8.928,0xcfbba5);
  f.pole(0,0,base+height+7.5,.21,.44,0xff3126,16,11.711);
}

function towerSkin(f,w,d,H,style){
  if(Math.abs(f.x)>115||Math.abs(f.d-33)>154)return;
  const r=randomStream(Math.floor(style*55551));
  const side=r()<.45?1:-1;
  const A=style%4;
  if(A>=2&&A<3){
    for(let j=3.119;j<H-.61;j+=3.057){
      f.box(0,0,j,w+.874,d+.89,.16,0x6e6861,0);
      f.box(0,0,j+.47,w+.762,d+.714,.631,0x736b5c,14);
      f.box(0,0,j+.86,w+.829,d+.763,.058,aluminium);
      if(w>11)f.box(w*.193,0,j+1.588,.173,d+.735,3.061,iron,0);
    }
  }else if(A>=1&&A<2){
    const x=w*.377*side;
    f.box(x,0,H*.499,1.324,d+.128,H,0x777268,0);
    for(let h=1.784;h<H;h+=3.057)f.box(x,0,h,.744,d+.164,1.291,0x424446,20);
    for(let dd of [-.5,.5])f.box(x-.69,dd*d,H*.5,.14,.246,H+.187,iron);
  }else if(A<1){
    f.box(0,d*-.472,H*.51,w+.349,1.132,H*1.021,0x83796d,0);
    for(let j=0;j<3;j++)f.box(w*.157*side+j*.218,d*-.482,H*.517,.124,1.352,H*1.03,iron);
  }else{
    for(let k=-1;k<=1;k++)f.box(w*k*.373,0,H*.5,.131,d+.349,H,0x8a867b,4);
    f.box(0,0,H-.531,w+.23,d+.261,.534,0x525654,4);
  }
  if(r()>.51){
    f.box(-w*.29,d*.194,H+.9,w*.212,2.661,1.756,0x736f67,14);
    for(let j=0;j<3;j++)f.box(-w*.29+.387*j,d*.136,H+2.436,.136,.142,1.714,iron);
  }
}
function tower(f,w,d,floors,r,simple=false,lamp=false){
  const H=floors*3.057+.121,c=pick(faceColors,r);
  f.site.stats.buildings++;
  const style=r()*46.;
  f.box(0,0,H*.5-.117,w,d,H+.234,c,15,style,.787+.21*r(),true);
  f.box(0,0,H+.04,w+.362,d+.316,.285,iron,4);
  if(!simple){
    const side=r()>.5?1:-1;
    for(let j=1;j<floors;j++){
      const h=j*3.057;
      f.box(0,0,h,w+.462,d+.36,.178,0x76716d,0);
      if(j>1&&side<0)f.box(0,-d*.5-.217,h+.419,w+.036,.241,.765,0x646059,4);
    }
    f.box(side*w*.415,0,H*.5,w*.153,d+.948,H+.401,0x73716d,0);
    roofKit(f.at(0,-d*.5),w,d,H+.12,r,false);
  }else{
    f.box(w*.19,0,H+1.209,w*.35,d*.415,2.426,iron,0);
  }
  if(simple)towerSkin(f,w,d,H,style);
  if(f.d===-176)aerial(f.at(-w*.163,-d*.178),H+.276);
  if(lamp){
    const x=w*.189;
    f.pole(x,0,H+4.638,.122,7.211,dark);
    f.pole(x,0,H+8.323,.187,.404,0xff3619,16,5.681);
  }
}

function zelkova(f,x,d,height,r,dense=true){
  const size=height*.257;
  f.site.stats.vegetation++;
  if(dense){
    // Reserve the same random sequence as the old 11 x 6 branch clusters
    // so changes to a tree never change the architecture of its street.
    const tilt=r(),tone=pick([0xe1eacc,0xe6e5b8,0xf4f9df,0xebeed1,0xe4efe5],r);
    for(let j=2;j<11*(2+6*5);j++)r();
    f.zelkova(x,d,height*.936,Math.min(3.64,height*.612),tilt*2*PI,tone);
    f.box(x,d,.12,.847,1.28,.033,0x68645c,7);
    f.box(x,d,.137,.772,1.174,.025,0x51473a,26);
    f.pole(x,d,.14,.202,.029,0x332d24,8);
    for(const e of [-1,1]){
      f.box(x+e*.181,d,.49,.061,.067,.743,0x685038,6);
      f.box(x+e*.187,d,.71,.079,.077,.047,0x32322b);
    }
    f.box(x,d-.126,.718,.49,.035,.066,0x3a3a37);
    return;
  }
  f.pole(x,d,height*.28,.147,height*.566,0x59483a,6);
  const n=dense?11:6;
  for(let i=0;i<n;i++){
    const a=i*2.3991+.247*r();
    const length=size*(.93-.583*i/n);
    const dx=Math.cos(a)*length,dz=Math.sin(a)*length;
    const h=height*(.53+.403*i/n);
    const b=[x+dx*.57,d+dz*.57,h-.621];
    f.rod([x,d,height*(.26+.158*i/n)],b,.052+.035*r(),0x504439,6);
    f.rod(b,[x+dx,d+dz,h],.031,0x484033,6);
    const count=dense?6:3;
    for(let j=0;j<count;j++){
      const s=size*(.4+.315*r());
      const co=pick([0x30402b,0x415629,0x273b27,0x3b5128,0x566933,0x556333],r);
      f.clump(x+dx+(r()-.5)*s,d+dz+(r()-.5)*s,h+(r()-.39)*s,s*1.4,s*1.17,s*1.135,co,a+j,j*.297);
    }
  }
}
function utility(f,s,p,x,r,fine,light=true){
  const height=10.24+r()*.44;
  f.pole(s*x,p,height*.5,.137,height,0x7b7b73,0);
  f.pole(s*x,p,1.063,.157,1.856,jet,4);
  if(fine)for(const y of [.73,.888,1.046,1.204,1.362])f.pole(s*x,p,y,.159,.078,0xb38638,4);
  for(let j of [7.55,9.68]){
    f.box(s*x,p,j,1.728,.083,.088,iron);
    if(fine)for(let k=-1;k<=1;k++)f.pole(s*x+k*.683,p,j+.132,.064,.292,cream,13);
  }
  if(fine){
    f.pole(s*x+.493,p,8.41,.317,.814,0x97988c,4);
    f.pole(s*x+.493,p,8.853,.336,.075,iron);
    for(const y of [4.48,5.29,5.69,7.12,8.86])f.pole(s*x,p,y,.165,.057,jet);
    f.box(s*x,p-.213,4.736,.393,.283,.731,0x7f807b,20);
    f.wire([s*x-.69,p,7.63],[s*x+.492,p,8.867],.875,.017,9);
    f.rod([s*x,p,8.989],[s*x+.766,p,9.686],.021,iron);
  }
  if(light){
    f.rod([s*x,p,4.854],[s*(x-1.163),p,5.564],.041,dark);
    f.box(s*(x-1.242),p,5.542,.86,.311,.181,0x565653,4);
    f.box(s*(x-1.242),p,5.432,.716,.238,.059,r()<.414?0xc4e8ff:0xffdc99,16,5.712);
  }
}
function cables(f,s,a,b,startX,endX,r,dense){
  const count=dense?7:3;
  for(let j=0;j<count;j++){
    const x=[-.685,0,.685,-.55,-.052,.12,.481][j];
    const h=[9.849,9.849,9.849,7.693,7.236,7.115,6.917][j];
    const sag=[.565,.431,.526,.575,.771,.863,.675][j];
    f.wire([s*startX+x,a,h],[s*endX+x,b,h],sag*(.731+.351*r()),j===4?.026:.0124,dense?9:5);
  }
}
function footway(f,s,start,end,edge,width){
  const centre=(start+end)*.5,len=end-start;
  f.box(s*(edge+width*.5),centre,.038,width,len,.146,0x8a8781,10);
  f.box(s*(edge+.086),centre,.065,.172,len,.132,0xa5a09a,0);
  if(start<103)f.box(s*(edge+.782),centre,.119,.296,len-.061,.016,0xb79549,9);
  if(start<65){
    for(let k=start+1.06;k<end-.38;k+=5.638){
      f.box(s*(edge+.197),k,.425,.107,.107,.651,iron);
      f.box(s*(edge+.197),k,.614,.122,.122,.117,0xf2d283,4);
      f.box(s*(edge-.145),k+.487,.009,.257,.448,.018,jet,7);
    }
  }
}
function street(f,id){
  const back=id===0,right=id===1;
  for(const s of [-1,1]){
    const r=randomStream(181898+id*123+(s+1)*233);
    if(back){
      footway(f,s,-1.971,216.,3.85,3.09);
    }else{
      if(s===-id)footway(f,s,12.79,22.,2.253,3.068);
      else footway(f,s,12.79,22.,2.147,3.306);
      footway(f,s,22.,26.25,2.326,3.108);
      footway(f,s,26.25,30.1,2.918,2.688);
      footway(f,s,30.1,195.,3.327,2.963);
    }
    const farSide=!back&&s===-id;
    if(back){
      const front=f.at(s*6.428,-4.61,-s*PI*.5);
      house(front,10.21,9.266,s>0?4:3,r,{style:1,fine:true,side:s>0?-1:1,fence:true});
      const entry=f.at(s*6.341,6.744,-s*PI*.5);
      house(entry,10.42,9.211,s>0?3:2,r,{style:s>0?4:2,store:s>0?3:0,fine:true,side:s});
      zelkova(f,s*5.17,1.183,5.683,r);
    }else{
      if(!farSide){
        // The original south corners terminate at d=23 and 21 m.
        // Close the gap without covering either of the original crossings.
        const door=f.at(s*4.437,12.512,-s*PI*.5);
        house(door,5.726,right?6.01:5.158,right?3:4,r,
          {store:right?20:19,fine:true,style:right?4:0,side:s});
      }
      if(!right&&farSide){
        // The left fork runs under the curving railway. Only a kiosk and
        // trees stand in the angle between the old shop and its abutment.
        const kiosk=f.at(s*4.81,19.969,-s*PI*.5);
        house(kiosk,7.69,3.233,1,r,{store:5,fine:true,style:3,side:s});
      }else{
        const door=f.at(s*4.795,19.822,-s*PI*.5);
        const store=right?(farSide?2:11):4;
        house(door,7.286,7.6,right?(farSide?3:5):3,r,
          {store,fine:true,style:store===2?3:store===11?1:2,side:s});
      }
    }
    let start=back?12.69:24.07;
    let seq=0;
    while(start<(back?157:158)){
      let width=6.58+6.32*r();
      const near=start<65;
      if(!back&&!right){
        const closed=farSide?[24,60.54]:[41.,88.87];
        if(start+width>closed[0]){
          if(start<closed[0]-5.7)width=closed[0]-start-1.1;
          else if(start<closed[1])start=closed[1];
        }
      }
      let depth=6.43+4.386*r();
      let center=start+width*.5;
      if(start>86){
        const setback=!right&&!back&&s<0?18.067:6.2;
        tower(f.at(s*(setback+depth*.5),center,-s*PI/2),width,depth,3+whole(5,r),r,start>110);
      }else{
        let style=right?pick([1,2,3,0,4,0],r):pick([0,1,1,2,5,4],r);
        let floors=back?2+whole(5,r):right?2+whole(4,r):2+whole(3,r);
        const store=(right||r()<(back?.52:.263))?((seq*3+(s>0?7:1)+id*5+21)%24):-1;
        const offset=(back?6.444:!right&&s<0&&start>=82?18.067:5.846)+.481*r();
        house(f.at(s*offset,center,-s*PI/2),width,depth,floors,r,
          {style,fine:near,store,side:seq%3===0?s:0,fence:store===-1});
        if(start<62&&(!right||r()<.48)){
          const treeX=back?4.565+.173*Math.sin(start):offset-1.113;
          const size=4.41+2.37*r();
          const hedge=back&&seq===0;
          zelkova(f,s*treeX,start+(hedge?(s<0?4.428:2.975):.09),hedge?4.682:size,r);
        }
      }
      start+=width+.49+(seq%4===2?3.282:1.672*r());
      seq++;
    }
    // Receding utility runs set the scale of both forks.
    let prev=null;
    for(let j=0;j<9;j++){
      const pos=(back?3.08:16.34)+j*16.71+(s>0?3.112:0);
      const x=back?4.257:j===0?2.662:3.647;
      if(!back&&!right&&pos>31.6&&(s<0||pos<65.2)){prev=null;continue}
      if(s===1||j%2===0){
        utility(f,s,pos,x,r,j<4,j%2===0||s===1);
        if(prev)cables(f,s,prev[0],pos,prev[1],x,r,j<5&&s===1);
        prev=[pos,x];
      }
      if(s===1&&j%2===0&&j<6&&(back||right||pos<30.)){
        f.wire([x,pos,7.236],[-x,pos-3.112,7.693],.572,.017);
        f.wire([x,pos,7.115],[-x,pos-3.112,7.42],.791,.011);
      }
    }
  }
  if(back){
    const name=f.at(-4.16,18.94);
    fascia(name,1.027,0,5.814,2.235,.611,40,.373,true);
    name.box(1.148,.04,6.226,2.39,.077,.057,iron);
    name.pole(0,0,3.11,.104,6.226,iron);
  }else{
    const ad=f.at(-3.729,34.48);
    fascia(ad,.348,0,4.263,1.936,.562,right?41:44,.53,true);
    ad.pole(-.26,0,2.32,.077,4.658,iron);
  }
}

function farEnd(f,id){
  const r=randomStream(4219+584*id);
  const z=id===0?134.42:id===1?113.14:222.86;
  const color=id===1?0x384d51:0x595c59;
  // Open pedestrian bridge. Pier spacing leaves both lanes clear, and
  // the upper level creates a second vanishing point in the mist.
  f.box(0,z,5.531,13.66,2.774,.793,color,4,0,1,true);
  f.box(0,z-1.321,6.339,13.746,.178,.983,0x515451,20);
  f.box(0,z+1.274,6.348,13.753,.159,1.037,iron,20);
  f.box(0,z-1.354,6.986,13.851,.127,.063,0x777d79);
  for(let k=-14;k<=14;k++)f.box(k*.467,z-1.352,6.484,.069,.134,.945,iron);
  for(const sign of [-1,1]){
    f.box(sign*5.191,z,2.551,.729,2.176,5.248,color,0);
    f.box(sign*5.163,z-1.203,3.36,.38,.112,.386,0xffc988,16,4.382);
    f.box(sign*4.8,z-1.294,7.682,.091,.084,2.117,iron);
    f.box(sign*4.8,z-1.294,8.72,.432,.204,.211,0xffdcaf,16,3.383);
  }
  fascia(f,.162,z-1.578,6.11,3.685,.887,id===0?40:41,.86);
  for(const s of [-1,1]){
    for(let j=0;j<7;j++){
      const p=166.+j*14.176;
      const offset=(id===-1&&s<0&&p<218)?13.5:0;
      const x=s*(offset+10.736+2.34*r());
      tower(f.at(x,p),10.12,12.68,2+whole(7,r),r,true);
      if(j<3)zelkova(f,s*(4.666+offset),p,5.698+3.68*r(),r,false);
      f.box(s*(4.357+offset),p,3.534,.16,.193,7.163,iron);
      f.box(s*(4.083+offset),p,6.027,.816,.379,.123,0xffdbaa,16,4.628);
    }
  }
  for(let n=-2;n<=2;n++){
    const h=9+whole(12,r);
    tower(f.at(n*22.18+2.11,274+14*r(),PI*.158),18.46,16.61,h,r,true,true);
  }
  // Projecting floors at the back of a transport hall span the railway
  // access road. Cars pass under its 5.1 metre opening on their way out.
  const end=id===-1?235:191+8*id;
  for(const x of [-7.41,7.41])f.box(x,end,2.563,4.279,11.127,5.18,iron,0);
  f.box(0,end,12.5,18.94,11.564,14.9,0x877c71,15,3.723,1,true);
  f.box(0,end-5.814,5.313,19.131,.155,.317,jet,4);
  f.box(1.91,end,21.19,8.81,7.3,2.571,iron,0);
}
function backWalls(root){
  const r=randomStream(68582);
  for(const [x,d,width,h,top,s] of [
    [-10.656,45.907,9.11,3.42,15.596,1],
    [10.669,44.452,8.55,3.42,15.596,1],
    [-11.367,23.578,9.226,3.184,15.36,1],
    [10.443,22.156,8.01,3.184,15.36,1],
    [9.167,52.193,5.21,3.184,9.272,1],
    [-11.367,10.86,9.226,3.184,15.36,-1],
    [10.443,11.274,8.01,3.184,15.36,-1]]){
    // Match the rear edge of the Hinode upper storeys in rail_lots.py.
    const slope=x===-10.656?.25:0,w=width*Math.hypot(1,slope);
    const f=root.at(x,d-slope*width*.5,(s>0?PI:0)+Math.atan(slope));
    const count=Math.round((top-h)/3.044);
    const isEast=x>0;
    const sign=isEast?1:-1;
    const cols=w>7?3:2;
    f.box(0,-.084,top-.113,w+.118,.26,.27,0x6a6c66,4);
    for(let k=0;k<count;k++){
      const level=h+k*3.044;
      for(let j=0;j<cols;j++){
        const u=(j+.5-cols*.5)*(w-.614)/cols;
        if(isEast&&k===2&&j===1)continue;
        room(f,u,-.066,level+1.619,j===0?1.668:1.219,j===1?.853:1.386,r()>.76,r,true);
        f.box(u,-.208,level+2.47,1.857,.429,.093,iron,4);
      }
      f.box(0,-.065,level,w+.069,.159,.134,0x746f64,0);
      if(k!==1)ac(f,sign*(w*.5-.913),-.297,level+.471);
      f.rod([sign*(w*.5-.64),-.126,level+.39],[sign*(w*.5-.331),-.134,level+.22],.04,dark);
    }
    for(let a of [1,-1]){
      const u=a*(w*.5-.268);
      f.pole(u,-.16,(h+top)*.5,.064,top-h+.388,0x6c6761,4);
      for(let n=0;n<count;n++){
        f.pole(u,-.16,h+.12+n*3.044,.083,.125,iron);
        f.box(u,-.119,h+.12+n*3.044,.217,.2,.035,iron);
      }
    }
    if(count>2){
      f.box(0,1.368,top+.056,w-.241,2.346,.12,0x757774,0);
      f.box(-1.347,1.181,top+.61,1.861,1.343,1.11,0x797973,4);
      f.box(-1.347,1.181,top+1.181,1.949,1.475,.116,iron);
      for(let j=0;j<4;j++)f.box(-1.347,.503,top+.436+.122*j,1.573,.103,.052,jet);
      f.pole(w*.236,1.21,top+1.96,.033,4.467,iron);
      f.box(w*.236,1.21,top+3.999,2.214,.041,.04,iron);
      for(let n=0;n<9;n++)f.box(w*.236-.865+n*.207,1.21,top+4.009,.026,.879,.022,dark);
    }
  }
  // Back plates: the reverse view no longer exposes the untextured box.
  const post=root.at(-2.503,35.367,PI);
  post.box(0,-.012,4.415,1.255,.038,.45,0x61665f,4);
  for(let s of [-1,1]){
    post.box(s*.465,-.053,4.415,.069,.045,.456,0xa7a598);
    post.box(s*.244,-.044,4.433,.383,.027,.28,dark,20);
  }
  post.box(1.497,-.041,4.393,1.21,.024,.343,0xadb2a1,12,40,.438);
}
function skyline(root){
  const r=randomStream(598118);
  // The original far avenue is kept intact. Fill the open blocks on its
  // flanks and behind the first camera. Neither railway nor traffic paths
  // run through these footprints.
  for(const s of [-1,1]){
    const xs=[24.33,39.21,55.,70.,86.,105.,124.,146.];
    for(let j=0;j<xs.length;j++){
      const x=xs[j]*s;
      for(let d=-139;d<147;d+=14.3+r()*5.7){
        if(Math.abs(d-32.95)<22||Math.abs(d-107.54)<12||Math.abs(d-x*.4986-58.2)<16.5)continue;
        const close=Math.abs(d-32)<75&&j<3;
        const w=9.7+2.733*r(),depth=10.67+2.41*r();
        const floors=close?3+whole(4,r):3+whole(9,r);
        const z=x>59&&d>77&&d<103?(d<92?73:104):d;
        tower(root.at(x+.268*r(),z),w,depth,floors,r,!close||j>2,!close&&floors>10&&r()>.62);
      }
    }
  }
  for(let i=0;i<140;i++){
    const a=.767+(PI*2-1.534)*(i+.38*r())/140;
    const radius=181+87*r();
    const x=radius*Math.sin(a),d=32.83+radius*Math.cos(a);
    if(Math.abs(x)<11||Math.abs(d-33)<9||Math.abs(d-107.58)<11)continue;
    const h=4+whole(16,r);
    const z=x>121&&d>67&&d<112?62:x< -133&&d>6&&d<45?2:d;
    tower(root.at(x,z,a),8+12*r(),10+11*r(),h,r,true,h>8&&r()>.6);
  }
  for(let [x,d] of [[-178,2],[175,42],[-19,-176],[-38,-138],[25,-149],[84,70],[37,-71]]){
    tower(root.at(x,d),13.62,14.375,12+whole(7,r),r,false,true);
  }
}
function deckKit(track){
  const r=randomStream(2005111);
  for(const lane of [0,4.61]){
    // Near and return track are both 1067 mm. Keep actual sleeper pitch
    // and the offsets of the machined rail heads from the source deck.
    for(let i=-52;i<=51;i++){
      const x=i*.602-.000033+(lane?-.301:.301);
      if(Math.abs(x)>30.54)continue;
      const gap=lane?x< -26.02||x>26.64:x< -14.661||x>14.098;
      if(gap)track.box(x,lane,5.791,.219,2.47,.158,0x686456,0,0,.792);
      for(let s of [-1,1]){
        track.box(x,lane+s*.534,5.876,.187,.404,.028,0x43413c,13,0,.68);
        for(let d of [-1,1])track.box(x,lane+s*.534+d*.113,5.915,.086,.067,.054,0x776558,13);
      }
    }
    for(const s of [-1,1]){
      track.box(0,lane+1.338*s,5.806,61.18,.043,.173,0x504a40,4);
      track.box(0,lane+1.697*s,5.814,61.18,.216,.167,0x6a685f,0);
      if(Math.abs(lane+1.697*s-2.305)<1.6)continue;
      for(let i=0;i<66;i++){
        const x=-29.07+.895*i;
        track.box(x,lane+1.692*s,5.897,.693,.218,.031,0x646157,7);
      }
    }
  }
  for(const s of [-1,1]){
    const y=s>0?6.801:-2.044;
    for(let i=0;i<=32;i++){
      const x=-28.442+i*1.782;
      track.box(x,y,6.066,.043,.062,.671,0x63665d,4);
      if(i%6===0){
        track.box(x,y-.056,6.195,.271,.097,.413,0xbaab94,4);
        track.box(x,y-.115,6.13,.172,.039,.02,0x323b38,4);
      }
    }
    track.box(0,y,6.391,57.91,.062,.052,0x616359,4);
    track.box(0,y,6.167,57.91,.034,.021,0x434d48);
    track.box(0,y+.112*s,5.83,58.,.225,.212,0x59635f,7);
    for(let i=-14;i<=14;i++){
      const x=i*1.908;
      track.box(x,y+.112*s,5.942,.034,.231,.022,iron);
    }

  }
  // Service catwalk boxes and orange warning paint along the median.
  for(const x of [-18.233,-9.086,3.607,12.83,23.891]){
    track.box(x,2.305,6.229,.67,.429,.963,0x707c79,4);
    track.box(x,2.305,6.721,.73,.488,.079,0x8b928e,4);
    track.box(x,2.066,6.46,.312,.061,.044,0xb2a576);
  }
}
function railway(root){
  const r=randomStream(4313);
  const track=root.at(0,55.6,Math.atan2(.446198,.894934));
  deckKit(track);
  viaduct(root);
  // Buildings on the inside of the bends. The trains keep moving behind
  // them for several seconds before their last coach leaves the district.
  for(const side of [-1,1]){
    const extension=side<0?3.88:0;
    const q=station(side*49.4,2.305-side*(9.93+extension*.5));
    tower(root.at(q.x,q.d,q.angle),11.192,7.632+extension,side<0?7:6,r,false,true);
  }
  // A covered crossing over the new residential fork. Keep the two
  // road lanes clear between the paired portals.
  const cross=root.at(-49.452,32.99,PI/2);
  for(const z of [-3.15,3.142]){
    cross.box(0,z,4.126,9.154,.93,.563,0x515e59,4);
    for(const x of [-4.176,4.176]){
      cross.box(x,z,2.018,.593,1.077,4.221,0x8e9081,0);
      for(let h=.34;h<2;h+=.43)cross.box(x,z,h,.623,1.127,.217,0xbd963e,4);
    }
    cross.box(.012,z,3.81,2.312,.161,.078,0xffd99a,16,4.348);
  }
  fascia(cross,.024,-3.735,4.148,2.688,.358,42,.425,true);
  // Add a few warm pools and conduits to the back of the original bridge.
  for(let x of [-8.511,8.777]){
    track.box(x,7.08,5.22,1.529,.151,.317,0x747570,4);
    track.box(x,7.169,5.139,1.381,.103,.113,0xffedce,16,4.914);
  }
  for(let y of [4.883,5.422])track.box(0,7.047,y,32.51,.083,.082,dark);
  for(let i=0;i<25;i++)track.box(-15.67+i*1.319,7.084,5.049,.144,.134,1.243,0x4a5b57,4);
}
// Continue the stairway and arcade module past the far stop line. The
// open lower storey leaves the complete downhill traffic path accessible.
function westernArcade(f){
  const r=randomStream(163917);
  for(let s of [-1,1]){
    for(let [k,z] of [87.315,95.205,101.31,116.297,124.378,134.385,147.78,160.38].entries()){
      const d=z+(s===1?.346+(k%3)*.276:-.953-(k%2)*.437);
      const len=k<3?4.654:5.381;
      const x=4.612*s;
      f.box(x,d,2.991,.912,len,.141,pick(shopColors,r),6,0,.989,true,-.014);
      f.box(4.204*s,d,2.914,.1,len,.228,pick(shopColors,r),4);
      f.box(4.322*s,d,2.858,.174,len-.415,.066,r()<.6?0xffdf9a:0xd2eae4,16,.714+1.769*r());
      for(let h of [-.47,.47]){
        const y=d+len*h;
        f.pole(x,y,1.474,.059,2.933,0x736759,4);
        f.pole(x,y,.256,.098,.438,dark);
        f.rod([x,y,2.459],[x+s*.459,y,3.263],.043,iron);
      }
      const front=f.at(x-.02*s,d-len*.5-.148);
      if(k%3===1){
        fascia(front,0,0,2.875,1.232,.411,12+whole(7,r),.513);
      }else{
        const p=s*4.432;
        f.box(p,d-len*.5,.693,.576,.127,1.189,jet);
        f.box(p,d-len*.5-.074,.788,.473,.04,.899,cream,18,(whole(6,r)+(s===1?2:0))%6,.639);
        f.box(p,d-len*.5,.179,.613,.479,.108,iron);
      }
      f.pole(s*4.012,d,1.684,.061,3.296,dark);
      for(let k=0;k<3;k++)f.pole(s*4.012,d,.54+.19*k,.067,.101,0xbca54f,4);
      f.box(s*4.012,d,3.278,.373,.32,.158,iron);
      f.box(s*4.012,d,3.166,.261,.243,.085,0xffdbb9,16,1.441+r()*1.689);
      for(let y of [.343,.766])f.box(4.09*s,d,y,.056,len,.052,0x36372f);
      for(let j=0;j<=4;j++){
        const z=d+(j/4-.5)*len;
        f.pole(s*4.09,z,.457,.047,.909,0x454745);
      }
    }
    const end=[128.26,146.66,163.23,181.43,197.15,215.17,236.93];
    for(let [j,d] of end.entries()){
      if(j>1)utility(f,s,d,4.837,r,false,true);
      if(j>2)cables(f,s,end[j-1],d,4.837,4.837,r,false);
      zelkova(f,s*(4.216+.116*r()),d+1.986*s,5.172+1.637*r(),r,false);
      if(j>1)tower(f.at(s*11.962,d),10.374,13.215,3+whole(3,r),r,true);
    }
    for(let j=0;j<16;j++){
      let d=157.24+j*4.47;
      f.box(4.16*s,d,.47,.132,.156,.945,iron);
      f.box(4.16*s,d,.861,.158,.19,.158,0xafa181,16,.318);
      f.box(4.16*s,d+2.248,.62,.139,4.579,.317,0x858577,4);
    }
  }
  const z=175.129;
  f.box(0,z,5.838,14.817,2.262,.95,0x475c57,4,0,.957,true);
  for(let side of [-1,1]){
    const x=side*5.38;
    f.box(x,z,2.681,1.131,2.076,5.372,0x82766c,0);
    f.box(x,z-.437,4.964,2.531,1.23,.52,iron,4);
    f.box(side*3.81,z-1.032,5.342,.869,.283,.158,0xffd5a4,16,3.348);
    f.box(side*3.689,z-1.248,7.99,.127,.137,3.272,iron);
    f.box(side*3.689,z-1.254,9.674,.989,.328,.294,0xf9ecce,16,3.19);
  }
  for(let j=-17;j<=17;j++)f.box(j*.421,z-.984,6.839,.07,.092,1.173,iron);
  for(let h of [6.71,7.414])f.box(0,z-.992,h,14.617,.117,.101,0x787974,4);
  fascia(f,1.041,z-1.264,5.884,3.816,.933,44,.756);
  // A distant office cluster, split at grade for the road.
  f.box(.169,231.423,12.49,27.652,15.402,15.951,0x8d8983,15,16.727);
  for(let s of [-1,1])f.box(s*8.558,231.423,2.317,7.324,15.13,4.774,0x817d73,0);
}
function cornerFurniture(root){
  // A weathered plank on the cross rails, under the original raised type.
  root.box(8.674,35.07,3.032,4.083,.057,.492,0x8b4d28,28);
  for(const y of [2.778,3.288])root.box(8.674,35.072,y,4.149,.087,.033,0x573321,6);
  for(const s of [-1,1])for(const y of [2.844,3.222])root.box(8.674+s*1.968,35.038,y,.027,.024,.027,0x9f8261,4);
  // Back of the parking pylon, seen from under the tracks.
  const parking=root.at(-5.052,42.211,PI+.1825);
  parking.box(0,-.012,2.489,.809,.035,.809,0x424749,4);
  parking.box(0,-.036,2.489,.768,.022,.765,0xdde6ff,12,45,1.213);
  parking.box(0,-.014,1.918,.719,.038,.16,0xe4dbb5,12,61,.554);
  // Service panel, locking pins and heat exchanger of the vending machine.
  const rear=root.at(-5.528,37.096,PI-.109);
  rear.box(0,-.015,1.027,.942,.044,1.592,0xb5b5ac,4,0,1.45);
  rear.box(.014,-.044,1.132,.807,.021,1.222,0xb0b7b1,13,0,1.72);
  rear.box(0,-.068,.637,.691,.024,.211,0x6e7775,20,0,1.67);
  rear.box(0,-.068,1.431,.723,.024,.187,cream,12,51,.364);
  rear.box(0,-.067,1.635,.757,.023,.068,0xc4835b,4);
  for(let c of [-1,1]){
    rear.box(c*.377,-.044,.378,.115,.084,.285,iron,4);
    for(let y of [.769,1.231,1.684])rear.box(c*.348,-.061,y,.026,.015,.024,jet);
  }
  // The small menu has two readable faces. Preserve its actual inclination.
  const board=root.at(5.164,35.593,PI-.224);
  for(const [h,w,b,m,k,power] of [[1.111,.512,.146,12,56,.613],[.757,.408,.468,18,4,1.293]]){
    board.box(0,-.033+.182*(h-.866),h,w,.012,b,cream,m,k,power,false,-.181);
  }
  const cabinet=root.at(-4.163,39.814,PI);
  cabinet.box(0,-.016,5.325,.661,.041,.473,0x727c7c,4,0,1.64);
  for(let j of [-1,1]){
    cabinet.box(j*.158,-.043,5.354,.28,.033,.231,0x424748,20,0,1.48);
    cabinet.box(j*.322,-.027,5.18,.061,.071,.096,iron,4);
    for(const x of [.105,.216])cabinet.pole(x*j,-.037,4.969,.021,.398,0x383f40);
  }
  cabinet.box(0,-.016,4.835,.552,.062,.071,0x999586,4);
  cabinet.box(-.346,-.019,4.846,.218,.059,.047,0x3d423f,13);
  cabinet.box(0,-.047,5.173,.36,.027,.079,0xaa9c7b,12,52,.308);
  const casing=root.at(-5.091,35.55,PI);
  casing.box(0,-.012,5.106,1.114,.042,1.437,0x737976,4,0,1.38);
  for(let side of [-1,1]){
    const x=side*.267;
    casing.box(x,-.038,5.091,.496,.028,1.297,0x9a9a8e,4,0,1.272);
    casing.box(x,-.063,4.673,.419,.03,.208,0x57605f,20);
    for(let top of [4.536,5.65])for(let e of [-1,1])
      casing.box(x+e*.171,-.06,top,.037,.024,.027,iron,13);
  }
  casing.box(-.266,-.064,4.932,.428,.023,.122,cream,12,52,.185);
  casing.box(0,-.066,5.74,1.147,.111,.051,aluminium,4);
  casing.box(0,-.068,4.467,1.147,.11,.059,iron,4);
  // Ground-floor service entrance and community notice board opposite.
  const door=root.at(8.42,22.169,PI);
  door.box(0,-.019,.324,3.761,.099,.41,0x807666,0);
  door.box(.71,-.085,1.329,1.334,.197,2.338,0x434843,4);
  door.box(.71,-.188,1.325,1.161,.055,2.221,0x706c5c,6);
  door.box(.71,-.226,1.714,.85,.039,.852,0x384952,11,6,.483);
  door.box(.71,-.243,1.612,.897,.053,.056,dark);
  door.box(.212,-.255,1.113,.055,.085,.321,aluminium);
  door.box(.685,-.164,.182,1.468,.546,.148,0x7e7c72,0);
  door.box(.74,-.269,2.603,1.771,.957,.12,0x484844,4,0,1.,true,.135);
  door.box(.712,-.49,2.511,.751,.151,.046,0xffd5ab,16,1.263);
  door.box(-.822,-.122,1.345,1.191,.166,1.096,0x544733,6);
  door.box(-.826,-.218,1.711,1.102,.051,.248,cream,12,57,.24);
  for(let i=0;i<3;i++)door.box(-1.174+.347*i,-.221,1.219,.304,.038,.561,cream,18,4-i,.7);
  for(let j of [-1.643,1.674]){
    door.pole(j,-.185,1.639,.047,3.02,0x737877,4);
    for(let h of [.268,1.72,2.931])door.pole(j,-.185,h,.065,.076,dark);
  }
  // The original hinge positions are on the south return of Hinode Mart.
  const bins=root.at(-6.951,34.906);
  for(let j=0;j<3;j++){
    const x=(j-1)*.422;
    const paint=[0xc97b34,0x39403f,0x08746c][j];
    bins.box(x,.174,.166,.348,.371,.092,0x262c2c,4);
    bins.box(x,.005,.232,.36,.032,.023,0x797874,4);
    bins.box(x,-.013,.538,.286,.025,.125,0xd1cdbe,4);
    bins.box(x,-.029,.538,.271,.009,.106,0xffffff,12,48+j,.184);
    bins.box(x,-.006,.654,.299,.016,.015,paint,13);
    bins.box(x,-.009,.794,.291,.015,.018,aluminium,13);
    bins.box(x,.013,.345,.16,.04,.078,0xada99b,0);
    for(let s of [-1,1]){
      bins.box(x+s*.143,-.013,.276,.012,.012,.012,iron);
      bins.box(x+s*.118,-.038,.455,.013,.009,.012,iron);
    }
  }
  const end=bins.at(.618,.20,PI/2);
  end.box(0,0,.592,.297,.027,.191,0xbdbdb3,4);
  end.box(0,-.015,.592,.262,.009,.144,cream,12,58,.19);
  for(let h of [.709,.755])end.box(0,-.008,h,.243,.034,.026,aluminium,13);
  // Vending cabinet. The visible short side has its own fan and service doors.
  const edge=root.at(-5.571,36.757,-.0763).at(.169,0,PI*.5);
  const drink={box:(x,d,h,w,...args)=>edge.box(x*.663,d,h,w*.663,...args)};
  drink.box(0,-.361,1.685,.967,.032,.124,0x2c827e,13,0,1.995);
  drink.box(0,-.38,1.631,.967,.014,.031,0xca802f,13,0,2.907);
  drink.box(0,-.379,.85,.916,.036,1.257,0xa8aaa0,4,0,1.722);
  drink.box(0,-.397,.869,.847,.017,1.159,0xe2dfcf,13,0,1.684);
  drink.box(0,-.411,1.294,.724,.031,.199,0xeae3cf,12,51,.347);
  drink.box(0,-.419,.584,.713,.022,.316,0x918f86,20,0,1.632);
  drink.box(0,-.42,.398,.736,.023,.028,iron,13);
  for(let s of [-1,1])drink.box(s*.431,-.424,.918,.018,.02,1.133,aluminium);
  drink.box(.014,-.368,.194,.937,.022,.075,dark,4);
  drink.box(.314,-.422,1.031,.089,.036,.13,iron);
  drink.box(.315,-.445,1.05,.036,.017,.014,0x9adce5,16,1.47);
  for(let j=0;j<4;j++)drink.box(.312,-.445,1.009-j*.018,.051,.015,.008,0xaaaa9c);
  // Conduits, seams, fixings and the inspection number on the existing
  // bridge pier. Its two vertical faces are in railway coordinates.
  const track=root.at(0,55.6,Math.atan2(.446198,.894934));
  const pier=track.at(7.431,4.61,-PI*.5);
  const px=-1.43;
  pier.box(px,-.037,2.887,.734,.048,.308,dark,4,0,1.462);
  pier.box(px,-.071,2.885,.686,.024,.274,cream,12,54,.184);
  pier.box(px,-.042,2.551,.657,.046,.067,0xd3cfc1,4,0,1.884);
  for(let x of [-1.906,-1.829,-.913]){
    pier.pole(x,-.087,2.183,.028,4.216,0x929487,4,0,2.394);
    for(let j=0;j<6;j++)pier.box(x,-.086,.21+.793*j,.115,.105,.044,0xa49e8c,4);
  }
  pier.box(-.906,-.083,3.423,.38,.222,.391,iron,4,0,1.44);
  pier.box(-.904,-.206,3.456,.305,.045,.261,0x9c9b8f,20,0,1.151);
  pier.box(-1.351,-.061,3.134,1.107,.156,.071,0x767671,4,0,1.444);
  pier.box(-1.351,-.106,3.092,.766,.067,.036,0xffddb8,16,.976);
  for(let h of [.581,1.374,3.9])pier.box(0,-.013,h,3.987,.039,.019,iron);
}
function accents(f){
  // Casting collars on the two original pedestrian button posts.
  for(const x of [-4.637,4.637]){
    for(const h of [.301,.384,1.417,1.729,2.24])f.pole(x,30.547,h,.066,.043,0x949286,13);
    f.pole(x,30.547,.21,.107,.217,dark,4);
    f.box(x,30.476,1.685,.085,.021,.277,0xb5b589,12,38,.24);
    f.box(x,30.619,1.952,.097,.029,.331,0xb7b4aa,12,39,.13);
    for(const s of [-1,1])f.rod([x+.038*s,30.54,1.378],[x+.038*s,30.557,1.241],.013,iron);
  }
  // Power runs continue past the four old corners.
  for(let s of [-1,1]){
    for(let j=0;j<5;j++){
      const p=26.64+.219*j;
      f.wire([s*5.786,p,8.361-.169*j],[s*(s===1?19.452:16.34),30.179+.174*j,7.876-.174*j],.531+j*.087,.013,9);
    }
    f.wire([s*4.46,3.126,7.337],[s*5.327,17.416,7.637],.842,.021);
  }
}
export function district(scene,mat,data,leaves){
  const root=new Frame();
  alignWires(data);
  street(root.at(0,0,PI),0);
  street(root.at(0,32.99,-PI/2),1);
  street(root.at(0,32.99,PI/2),-1);
  cornerFurniture(root);railway(root);accents(root);skyline(root);backWalls(root);westernArcade(root);
  farEnd(root.at(0,0,PI),0);
  farEnd(root.at(0,32.99,-PI/2),1);
  farEnd(root.at(0,32.99,PI/2),-1);
  const park=garden(root);
  return {...root.site.finish(scene,mat,data,leaves),park};
}
