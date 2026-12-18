// Pixel layers are painted once at their native resolution. Only the scroll
// offsets, fireflies and shooting stars change during play.
const skies = [
  ['#151e58','#35479c','#956ada','#ff94b2','#ffd298'],
  ['#0c143a','#1c286b','#5e4da8','#b57cd8','#f1a5e3'],
  ['#210e42','#522667','#ac457e','#fd7777','#ffd59e'],
  ['#202668','#4c66be','#9a8cf6','#ffadbe','#ffebac'],
];
const mist = [
  ['#bc82ce','#745db2','#49478c','#273370','#182351','#4c9c9c'],
  ['#865cb4','#624599','#43337b','#242052','#14193a','#9a6bd9'],
  ['#c96283','#904077','#633364','#392455','#21173f','#e67f89'],
  ['#f69bb5','#b67bc7','#6c60a1','#393873','#1b2858','#4c9c9c'],
];
const TAU = Math.PI*2;
const mod = (n,d) => (n%d+d)%d;
function dice(seed) {
  return (n=1) => {
    seed = (Math.imul(1664525,seed)+1013904223)>>>0;
    return seed/4294967296*n;
  };
}
function surface(w,h,paint) {
  const tile = document.createElement('canvas');
  tile.width=w; tile.height=h;
  const g=tile.getContext('2d');
  g.imageSmoothingEnabled=false;
  paint(g);
  return tile;
}
function block(g,x,y,w,h,color) {
  g.fillStyle=color;
  g.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
}
function oval(g,x,y,rx,ry,color) {
  for(let i=-Math.floor(ry); i<=ry; i++) {
    const half=Math.round(rx*Math.sqrt(1-(i/ry)**2));
    block(g,x-half,y+i,half*2+1,1,color);
  }
}
function glow(g,x,y,r,c) {
  const gradient=g.createRadialGradient(x,y,0,x,y,r);
  gradient.addColorStop(0,c);
  gradient.addColorStop(1,c.slice(0,7)+'00');
  block(g,x-r,y-r,r*2,r*2,gradient);
}
function star(g,x,y,r,c) {
  block(g,x-r,y,r*2+1,1,c);
  block(g,x,y-r,1,r*2+1,c);
  if(r>=3) block(g,x-1,y-1,3,3,c);
}
function cloud(g,x,y,s,r,level) {
  const colors = [
    ['#ffd8bf','#ffabc2','#e387c8','#a16ac3','#875db2'],
    ['#ffd6e9','#f6acdf','#c180d5','#7353ae','#523c99'],
    ['#ffd89b','#ffa078','#e06583','#a74274','#79326c'],
    ['#fff9d6','#ffc2bc','#fd99c3','#a16ac3','#875db2'],
  ][level];
  const lobes=[];
  for(let dx=-64;dx<=64;dx+=5+r(9)){
    const rad=(1-Math.abs(dx)/76)*(8+r(23));
    lobes.push([dx,rad]);
  }
  for(let j=0;j<5;j++){
    for(const [dx,rad] of lobes){
      const ry=Math.round((rad-j*2.4)*s);
      if(ry<1)continue;
      for(let dy=0;dy<=ry;dy++){
        const w=Math.round(Math.sqrt(ry*ry-dy*dy)*1.5);
        block(g,x+dx*s-w+j*2,y-dy,2*w+1,1,colors[j]);
      }
    }
  }
  for(let j=0;j<17;j++)block(g,x+r(155*s)-90*s,y+r(6)-2,4+r(32*s),1,j%3?colors[3]:colors[1]);
}
function sky(g,w,h,level,hero) {
  const r=dice(134+level);
  const gradient=g.createLinearGradient(0,0,0,h*.71);
  skies[level].forEach((color,i)=>gradient.addColorStop(i*.25,color));
  block(g,0,0,w,h,gradient);
  const mx=hero?Math.floor(w*.778):355, my=hero?75:72, radius=hero?42:32;
  for(let i=0;i<1350;i++){
    const x=r(w),y=r(h*.52);
    g.globalAlpha=.08+r(.67);
    block(g,x,y,1,1,'#fffaff');
    if(i%39===0){
      glow(g,x,y,8,'#d5d5ff66');
      star(g,x,y,i%3?1:2,'#fffbdd');
    }
  }
  g.globalAlpha=1;
  glow(g,mx,my,radius*3.5,level===1?'#9bbdffbe':'#ffbb98bd');
  glow(g,mx,my,radius*1.6,'#ffefa4d9');
  oval(g,mx,my,radius+2,radius+2,'#ffffe762');
  oval(g,mx,my,radius,radius,level===1?'#def7ff':'#ffface');
  g.save();
  g.beginPath();g.arc(mx,my,radius-1,0,TAU);g.clip();
  for(let i=0;i<22;i++){
    const s=1+r(5);
    oval(g,mx+r(radius*2)-radius,my+r(radius*2)-radius,s*1.4,s,'#e7ae9a36');
  }
  g.restore();
  for(const [x,y,s] of [[.1,105,.94],[.24,122,.65],[.41,96,.77],[.56,120,1.1],[.7,108,.58],[.88,111,1.08],[1,89,.95],[.97,138,1.55],[.06,144,1.5]])cloud(g,x*w,y,s,r,level);
  for(let i=0;i<57;i++) {
    block(g,r(w),80+r(65),3+r(27),1,'#ffe0bc66');
  }
}
function pine(g,x,y,h,c,lit,r) {
  block(g,x,y-h,1,h,c);
  for(let i=3;i<h*.91;i++) {
    const b=Math.floor((i*.21)*(1-(i%6)*.075)+r(2));
    block(g,x-b,y-h+i,b*2,1,c);
    if(i%6===1 || r()>.84) block(g,x+b-2,y-h+i,2,1,lit);
  }
}
function spire(g,x,y,width,h,roof,r,p) {
  const left=x-width/2,top=y-h;
  block(g,left,top,width,h,p[2]);
  block(g,left,top,2,h,p[1]);
  block(g,left+width*.72,top,width*.28,h,p[3]);
  for(let k=top+6;k<y-4;k+=10) {
    for(let a=left+3;a<left+width-2;a+=5){
      const lit=r()>.28;
      block(g,a,k,2,4,lit?'#ffcf8c':p[3]);
      if(lit) glow(g,a+1,k+1,5,'#ffc45e55');
    }
    block(g,left-1,k+6,width+2,1,p[3]);
  }
  block(g,left-2,top,width+4,3,p[3]);
  for(let i=0;i<roof;i++){
    const span=Math.round((i/roof)**1.35*(width*.5+3));
    block(g,x-span,top-roof+i,2*span+1,1,p[3]);
    block(g,x-span,top-roof+i,Math.round(span*.85)+1,1,i%5?p[2]:p[1]);
    if(i%4===0)block(g,x-span,top-roof+i,1,1,'#ffe3aa');
  }
  block(g,x,top-roof-10,1,13,p[3]);
  for(let i=0;i<11;i++) block(g,x+i,top-roof-10+Math.sin(i*.5),1,i<8?4:2,'#ff879f');
  star(g,x,top-roof-11,2,'#ffed9c');
}
function island(g,x,y,s,r,p,keep) {
  if(keep) {
    for (const [dx,w,h,roof] of [[-31,10,39,20],[23,12,48,23],[3,19,64,33],[-14,14,50,23],[35,8,31,15],[0,48,20,11],[14,12,36,17],[-22,11,29,17]]) {
      spire(g,x+dx*s,y,w*s,h*s,roof*s,r,p);
    }
    oval(g,x,y,5*s,13*s,p[3]);
    oval(g,x,y,3*s,11*s,'#ffc68c');
    glow(g,x,y-5,15,'#ffa663a3');
  }
  for(let i=-64;i<=64;i++){
    const a=x+i*s;
    const span=(1-Math.abs(i)/65);
    const length=(10+34*span+Math.sin(i*.28)*6+r(9))*s;
    block(g,a,y,2,length,i%7<2?p[3]:p[2]);
    block(g,a,y-r(3),2,4,p[1]);
    if(r()>.8) block(g,a,y,1,r(14),p[5]);
    if(i%4===0&&(!keep||Math.abs(i)>37))pine(g,a,y,(7+r(18))*s,p[2],p[1],r);
    if(i===-35||i===31){
      block(g,a-3,y,6,110,'#b3e4ff90');
      block(g,a-3,y,1,110,'#fff9dc');
      block(g,a,y,2,110,'#fde4ff88');
    }
  }
}
function ridge(g,w,h,level,hero) {
  const r=dice(819),p=mist[level];
  for(let j=0;j<2;j++){
    let noise=0;
    for(let x=0;x<=w;x++){
      noise=noise*.95+r(4)-2;
      const y=h*.58+j*11+Math.sin(x*.04+j*3)*14+Math.sin(x*.09)*5+noise;
      block(g,x,y,1,h-y,p[j]);
      if(j&&x%3===0)pine(g,x,y+3,6+r(9),p[j],p[0],r);
    }
  }
  if(hero || level===2) island(g, hero?Math.round(w*.577):385,hero?129:150,hero?.81:1,r,p,true);
  else if(level!==1) island(g,291,110,.53,r,p,false);
  if(hero) island(g,w-19,72,.36,r,p,false);
  if(level===1) {
    for(let i=0;i<9;i++) {
      const x=i*64+r(32);
      for(let y=-3;y<177;y++){
        const dx=x+Math.sin(y*.035+i)*8;
        block(g,dx,y,11+y*.025,1,p[2]);
        if(y%39===0)for(let k=0;k<32;k++)block(g,dx+4+k,y-k,4,4,p[2]);
      }
      for(let j=0;j<18;j++)oval(g,x+r(55)-27,r(29),9+r(23),5+r(12),p[2]);
      for(let j=0;j<6;j++){
        const a=x+r(58)-29,b=19+r(43);
        block(g,a,0,1,b,p[2]);glow(g,a,b,8,'#f5adffaa');star(g,a,b,2,'#ffd6ea');
      }
    }
  }
  const lake=g.createLinearGradient(0,164,0,h);
  lake.addColorStop(0,p[0]);lake.addColorStop(.4,p[2]);lake.addColorStop(1,p[4]);
  block(g,0,164,w,h-164,lake);
  for(let i=0;i<460;i++){
    const x=r(w);
    block(g,x,165+r(32),1+r(17),1,Math.abs(x-(hero?w*.78:355))<r(48)?'#ffd2a4':'#edacdd5c');
  }
}
function forest(g,w,h,level,hero) {
  const p=mist[level],r=dice(227);
  for(let j=0;j<2;j++){
    for(let x=0;x<w;x++){
      const lift=hero?Math.max(0,Math.abs(x-w*.64)-w*.23)*.28:0;
      const y=194+j*13+Math.sin(x*TAU/w*4+j)*8-lift;
      block(g,x,y,1,h-y,p[3+j]);
      if(x%5===0) pine(g,x,y+2,(6+r(hero?18:33)+lift*.4),p[3+j],p[2+j],r);
    }
  }
  if(hero)for(const [dx,n] of [[0,122],[17,95],[31,62],[48,45]])pine(g,w-4-dx,204,n,p[4],p[3],r);
}
export function landscapeTile(level,hero=false) {
  const w=hero?640:480,h=hero?240:255;
  const skyLayer=surface(w,h,g=>sky(g,w,h,level,hero));
  const far=surface(w,h,g=>ridge(g,w,h,level,hero));
  const trees=surface(w,h,g=>forest(g,w,h,level,hero));
  const r=dice(535);
  const lights=Array.from({length:36},()=>[r(w),r(180)+10,r(9)]);
  return (g,cam,time)=>{
    g.imageSmoothingEnabled=false;
    g.drawImage(skyLayer,0,0);
    for (const [x,y,k] of lights){
      const t=Math.cos(k+time*2);
      if(y>90||t<.12)continue;
      g.globalAlpha=t;
      star(g,x,y,t>.85?2:1,'#fffbd5');
    }
    g.globalAlpha=1;
    const t=mod(time,7);
    if(t<1.24) {
      for(let i=0;i<42;i++){
        const x=w*.61-t*111+i;
        const y=6+t*54-i*.49;
        g.globalAlpha=(1-i/42)*Math.sin(t/1.24*Math.PI);
        block(g,x,y,1,1,'#fff8cf');
        if(!i)star(g,x,y,2,'#fff8cf');
      }
      g.globalAlpha=1;
    }
    g.drawImage(far,0,0);
    const offset=-Math.round(mod(cam*.37,w));
    g.drawImage(trees,offset,0);
    if(offset)g.drawImage(trees,offset+w,0);
    for(const [x,y,k] of lights){
      if(y<110)continue;
      const a=mod(x-cam*.54-time*k,w),b=y+Math.sin(k+time*1.6)*4;
      g.globalAlpha=.5+.42*Math.cos(k*3+time*2);
      block(g,a,b,2,2,'#ffefaa');
      block(g,a-1,b-1,4,4,'#ffd65d42');
    }
    g.globalAlpha=1;
  };
}
const cache=new Map();
export function drawWorld(g,level,cam,time,hero=false) {
  const key=hero?'cover':level;
  if(!cache.has(key))cache.set(key,landscapeTile(level,hero));
  cache.get(key)(g,cam,time);
}
