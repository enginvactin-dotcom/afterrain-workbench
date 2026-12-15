import * as T from 'three';

// Painted type on shop signs, small district plates and train notices.
// Each cell is a separate, unlit ink pattern, never a view of the street.
const panels=[
  ['茶房　青葉','AOBA   /   COFFEE & TEA','#244b43','#f8dfad'],
  ['コインランドリー','24 h     |     WASH & DRY','#eee7cd','#166778'],
  ['中華そば　白波','SHIRANAMI     •     昭和四十八年創業','#992b1a','#ffedbc'],
  ['藤井写真館','FUJII  PHOTO  STUDIO','#244364','#f5e9d9'],
  ['さくら薬局','SAKURA    +    調剤・くすり','#ece8ce','#26716c'],
  ['南口書房','BOOKS    /    MAGAZINES','#41423a','#f6eac9'],
  ['はなみずき','FLOWER    SHOP','#633f3c','#f8c8a2'],
  ['手打ち 蕎麦','そば処　井 上　　 since 1969','#43392d','#efd89f'],
  ['浅野クリーニング','ASANO   CLEANING','#e9dfc2','#27487b'],
  ['喫茶ノワール','CAFÉ   NOIR     •     2 F','#2d3935','#ffe5af'],
  ['桜川電器','SAKURAGAWA   ELECTRIC','#b24021','#fff3ce'],
  ['すずき酒店','地酒　　ビール　　たばこ','#26364a','#e6d7bd'],
  ['コバヤシ理容','KOBAYASHI     /     BARBER','#e1e1d0','#2f4e66'],
  ['赤松不動産','お部屋探し　　賃貸・売買','#e7dfc8','#84523d'],
  ['菓子処　月乃家','季節の和菓子　　つきのや','#6a4130','#fce3ba'],
  ['南町郵便局','〒   MINAMI-MACHI   POST OFFICE','#f3e6d1','#b32b1d'],
  ['東都タクシー','TOTO   TAXI   SERVICE','#336168','#f1e7d3'],
  ['魚介 炭火焼','本 日 の お す す め','#a32d16','#ffe5ae'],
  ['大野歯科','OHNO  DENTAL   CLINIC   2F','#deded4','#267482'],
  ['スナック　灯',' A K A R I    /    2 F ','#56334a','#ffdbc0'],
  ['青葉','喫茶','#264c44','#f7e4ae',1],['洗濯','24h','#e5e9d3','#17636c',1],
  ['中華そば','','#b43018','#ffdf9e',1],['写真館','','#213e57','#fff6d8',1],
  ['くすり','','#e9e6d2','#206059',1],['古書','','#ded4b3','#3e312a',1],
  ['花　店','','#763538','#ffc1af',1],['そば処','','#34423b','#ffe2ab',1],
  ['クリーニング','','#d2e6d8','#2a5576',1],['喫 茶','','#b4d4c7','#245044',1],
  ['電　器','','#94251c','#fff1bd',1],['地酒','','#263446','#fff1ca',1],
  ['理　容','','#f2e5d5','#204669',1],['不動産','','#ffeed1','#863b20',1],
  ['和菓子','','#744032','#f6dfb0',1],['ゆ う び ん','','#e9dfda','#b73c29',1],
  ['営業中','','#bc351d','#fff0ba',1],['駐輪禁止','','#ded6bc','#ba3323',1],
  ['押 ボ タ ン','','#fffde2','#24282a',1],['桜川  一 丁 目','','#235e68','#eef1e5',1],
  ['桜川一丁目','Sakuragawa 1','#195a72','#f1f1dc'],['東桜川','Higashi-Sakuragawa','#205977','#e5f3e7'],
  ['制限高　4.2 m','桜 川 鉄 道','#283f3b','#f1ce61'],['桜川橋りょう','桜 川 線　　S  1 8','#203b41','#ecddbc'],
  ['北口　↑  140 m','STATION   NORTH   EXIT','#175168','#ebead4'],['駐車場　P','24 h      100 円  /  30 分','#244c71','#f6ffff'],
  ['  18 - 40  ','桜 川  5 0 0','#254237','#f8f8d9'],['販売中','ICE   &   HOT','#c83620','#fff1c3'],
  ['燃やすごみ','BURNABLE','#ed8830','#fff8e1'],['缶・びん','CANS   /   GLASS','#434646','#fff8e5'],
  ['ペットボトル','PET   BOTTLES','#157a77','#f6f7df'],['日の出ドリンク','HINODE   /   COLD   ＆   HOT','#18847f','#fff8d9'],
  ['点検口　A 12','SAKURAGAWA   LINE','#244858','#e7e4cd'],['桜川架道橋','昭和  48  年  3  月　　桜川鉄道','#354340','#f1ecda'],
  ['桜川一丁目  8 - 2','SAKURAGAWA    1-8-2','#184764','#f0f0d9'],['消 火 栓','FIRE  HYDRANT','#993826','#fff3bf'],
  ['焼鳥　お持ち帰り','炭 火 串 焼　こ ば と','#402c26','#f4b57c'],['お知らせ','桜川一丁目  町内会','#345a58','#fff0ce'],
  ['ご協力ください','リサイクル　　ありがとう','#efe9cf','#34453e'],['注意　頭上  4.2 m','桜川鉄道　　保 線 区','#eac25b','#241d16'],
  ['桜川写真室','証明写真　　フィルム現像','#243f56','#f6ebcd'],['24 時間','P     /     PARKING','#f7e9cc','#36425a'],
  ['あじさい　680円','花  と  暮  ら  し　　 はなみずき','#304641','#f8e5c7'],['準備中','C L O S E D','#46312c','#e7cb9c']
];
export function plateAtlas(){
  const sheet=document.createElement('canvas');
  sheet.width=2048;sheet.height=2048;
  const c=sheet.getContext('2d',{alpha:false});
  const serif='"Yu Mincho","MS Mincho","SimSun",serif';
  const sans='"Yu Gothic","Meiryo","Microsoft YaHei",sans-serif';
  for(let i=0;i<panels.length;i++){
    const [main,sub,bg,ink,upright]=panels[i];
    c.save();c.translate((i%4)*512,Math.floor(i/4)*128);
    c.fillStyle=bg;c.fillRect(0,0,512,128);
    c.fillStyle=ink;c.strokeStyle=ink;c.lineWidth=2;
    c.textAlign='center';c.textBaseline='middle';
    if(i===45){
      c.fillStyle='#173976';c.fillRect(0,0,512,128);
      c.strokeStyle='#d8e5e2';c.scale(4,1);c.lineWidth=1.3;
      c.strokeRect(5,5,118,118);
      c.fillStyle='#ffffef';c.font='900 111px Arial';
      c.fillText('P',64,71,108);
    }else if(upright){
      c.translate(0,128);c.rotate(-Math.PI/2);
      c.strokeRect(8,8,112,496);
      const ch=Array.from(main.replace(/[ 　]/g,''));
      const step=Math.min((sub?357:443)/ch.length,126);
      c.font='800 '+Math.min(87,step*.915)+'px '+([22,25,27,31,34].includes(i)?serif:sans);
      ch.forEach((s,j)=>c.fillText(s,64,(sub?211:258)+(j-(ch.length-1)*.5)*step,93));
      c.font='700 37px '+sans;
      if(sub)c.fillText(sub,64,452,99);
    }else{
      c.font='800 '+(main.length>=8?56:68)+'px '+([0,2,5,6,7,9,11,14,17].includes(i)?serif:sans);
      c.fillText(main,256,52,468);
      c.globalAlpha=.89;
      c.font='600 19px '+sans;
      c.fillText(sub,256,105,449);
      c.fillRect(18,99,Math.max(14,211-c.measureText(sub).width*.5),2);
      c.fillRect(494,99,-Math.max(14,211-c.measureText(sub).width*.5),2);
    }
    c.restore();
  }
  const atlas=new T.CanvasTexture(sheet);
  atlas.name='町内の看板';atlas.colorSpace=T.SRGBColorSpace;
  atlas.flipY=false;atlas.anisotropy=4;
  return atlas;
}
