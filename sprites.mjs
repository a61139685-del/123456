// Hand-drawn pixel sprites. Each pose is cached, then composited with the
// player's optional camera portrait at display resolution.
const ink='#271937', dark='#49223c';
const coats={
  fox:['#fa772e','#ffb63f','#be3b27','#fff8dc','#ffc591'],
  bear:['#be7357','#eb9c68','#764056','#ffe2ae','#eda979'],
  monkey:['#a65536','#ea8a46','#713149','#ffda99','#ffaf6c'],
  cheetah:['#ffb125','#ffe679','#db591c','#fff1ca','#ffc576'],
};
const sprites=new Map();
function paint(character,pose,blink,smile,flow,photo) {
  const {id,colors}=character;
  const fox=id==='fox',monkey=id==='monkey',cat=id==='cheetah';
  const [fur,light,shadow,cream,warm]=coats[id];
  const canvas=document.createElement('canvas');
  canvas.width=82;canvas.height=68;
  const c=canvas.getContext('2d');
  c.translate(52,60);
  const box=(x,y,w,h,tint)=>{c.fillStyle=tint;c.fillRect(x,y,w,h);};
  function oval(x,y,w,h,tint){
    for(let i=-h;i<=h;i++){
      const half=Math.floor((w+.45)*Math.sqrt(1-(i/(h+.37))**2));
      box(x-half,y+i,half*2+1,1,tint);
    }
  }
  function patch(color,...pts){
    const rows=pts.filter((_,i)=>i%2);
    const bottom=Math.max(...rows);
    for(let y=Math.min(...rows);y<bottom;y++){
      let span=[];
      for(let i=0;i<pts.length;i+=2){
        const j=(i+2)%pts.length;
        if((pts[i+1]>y)!==(pts[j+1]>y)){
          span.push(Math.round(pts[i]+(y-pts[i+1])*(pts[j]-pts[i])/(pts[j+1]-pts[i+1])));
        }
      }
      span.sort((a,b)=>a-b);
      for(let i=0;i<span.length;i+=2)box(span[i],y,span[i+1]-span[i],1,color);
    }
  }
  if(fox) {
    c.save(); c.translate(0,flow);
    patch(ink,-8,-8,-18,-19,-27,-23,-36,-23,-44,-29,-45,-19,-41,-10,-34,-5,-23,-3);
    patch(shadow,-10,-9,-19,-18,-28,-21,-38,-20,-40,-12,-33,-7,-23,-5);
    patch(fur,-12,-11,-22,-19,-30,-21,-39,-21,-38,-14,-30,-9,-22,-8);
    patch(light,-18,-15,-25,-21,-34,-21,-33,-18);
    patch(cream,-42,-24,-37,-21,-31,-21,-33,-17,-29,-18,-32,-14,-30,-12,-36,-10,-40,-14);
    box(-38,-13,4,2,warm); c.restore();
  } else if(monkey||cat) {
    for(const [w,color] of [[4,ink],[2,fur]]){
      for(let i=0;i<=40;i++){
        const t=i/40;
        oval(Math.round(-8-28*t),Math.round(-11+Math.sin(t*Math.PI)*4-6*t**4+flow*t),w,w,color);
      }
      if(monkey)for(let i=0;i<48;i++){
        const t=i/10+Math.PI;
        oval(Math.round(-29+Math.cos(t)*7),Math.round(-17+Math.sin(t)*7+flow),w,w,color);
      }
    }
    if(cat){oval(-36,-17+flow,3,3,ink);box(-32,-12+flow,2,4,dark);box(-26,-11,2,4,dark);}
  }else {oval(-14,-9,6,6,ink);oval(-14,-9,4,4,light);}
  // Scarf tails and feet.
  const end=pose==='leap'?-37:-30;
  patch(ink,-6,-17,end,-22+flow,end+3,-17+flow,end-3,-14+flow,-8,-9);
  patch(colors.scarf,-9,-16,end+3,-20+flow,end+6,-17+flow,end+2,-15+flow,-8,-12);
  const stride=pose==='leap'?7:pose==='run'?4:0;
  for(const side of [-1,1]){
    const x=(6+stride)*side, y=pose==='leap'?-6:pose==='run'&&side===-1?-5:-3;
    oval(x,y,5,4,ink);oval(x,y,3,2,shadow);box(x-2,y-1,5,2,light);
  }
  oval(0,-10,12,9,ink);oval(0,-10,10,7,fur);oval(2,-9,6,5,cream);
  for(const side of [-1,1]){
    const x=side*(pose==='leap'?14:10),y=pose==='leap'?-12:-9;
    oval(x,y,5,5,ink);oval(x,y,3,3,fur);box(x-2,y-1,5,2,light);
  }
  oval(0,-15,14,5,ink);oval(-1,-15,12,3,colors.scarf);box(-7,-13,11,1,'#53749a');
  oval(7,-13,3,3,dark);oval(7,-13,2,2,'#ffb838');box(6,-14,2,2,'#fff7ac');
  c.translate(0,-2);
  for(const side of [-1,1]){
    c.save();c.scale(side,1);
    if(fox){
      patch(ink,4,-39,14,-52,18,-52,20,-42,19,-30);
      patch(fur,7,-39,15,-50,17,-49,18,-39,17,-33);
      patch(dark,9,-37,15,-47,17,-37);
      patch('#ff9980',11,-36,15,-43,16,-36);
      box(14,-51,4,3,ink);
    }else{
      const ex=monkey?19:14,ey=monkey?-30:-39,er=cat?7:9;
      oval(ex,ey,er,er,ink);oval(ex,ey,er-2,er-2,light);
      oval(ex,ey+1,er-4,er-4,shadow);oval(ex,ey+2,er-5,er-6,'#ff9f82');
    }
    c.restore();
  }
  oval(0,-28,21,16,ink);oval(0,-28,19,14,fur);
  oval(0,-32,17,10,light);oval(1,-29,17,11,fur);
  if(monkey) {
    oval(-6,-28,10,11,cream);oval(7,-28,10,11,cream);
    patch(ink,-6,-40,-8,-48,0,-45,5,-49,6,-41);
    patch(fur,-5,-39,-5,-45,0,-42,3,-45,4,-39);
  }
  if(fox||cat)for(const side of [-1,1]){
    c.save();c.scale(side,1);
    patch(ink,16,-33,23,-30,21,-27,24,-26,19,-19,9,-15);
    patch(cream,2,-23,13,-26,20,-28,18,-26,21,-25,17,-20,9,-17);
    box(15,-21,3,2,warm);c.restore();
  }
  oval(1,-21,fox||monkey?14:11,7,ink);
  oval(1,-22,fox||monkey?14:10,6,warm);oval(1,-23,fox||monkey?14:10,6,cream);
  if(cat)for(const [x,y] of [[-12,-37],[-4,-39],[4,-38],[13,-36],[-15,-31],[16,-30]]){
    oval(x,y,2,1,dark);box(x-1,y-2,2,2,dark);
  }
  if(!photo){
    for(const x of [-7,10]){
      if(blink) {box(x-3,-29,6,2,ink);box(x-2,-30,4,2,ink);}
      else {
        oval(x,-29,3,4,ink);box(x-1,-27,3,2,'#794055');
        box(x-2,-32,3,3,'#fff');box(x+1,-28,1,1,'#fff3af');
      }
      oval(x+(x<0?-5:5),-24,3,1,'#ff8981');
    }
    if(!monkey) {box(-1,-27,5,2,ink);box(0,-25,3,1,ink);}
    if(smile){
      oval(1,-22,4,3,ink);box(-3,-25,9,3,ink);box(-1,-22,5,2,'#ff7881');
    } else{
      box(1,-24,1,2,ink);box(-2,-23,3,1,ink);box(2,-23,3,1,ink);
    }
  }
  return canvas;
}
export function avatar(g,x,y,{size=1,time=0,run=false,air=false,boost=false,smile=false,avatarImage=null,photoAspect=1,character}={}) {
  const phase=Math.sin(time*(boost?22:16));
  const hop=run&&!air?-Math.round(Math.abs(phase)*2):0;
  const flow=Math.round(Math.sin(time*6)*1.5);
  const blink=!smile && time%4.7>4.54;
  const pose=air?'leap':run&&Math.abs(phase)>.53?'run':'idle';
  const key=[character.id,pose,blink,smile,flow,!!avatarImage].join('/');
  if(!sprites.has(key))sprites.set(key,paint(character,pose,blink,smile,flow,!!avatarImage));
  g.save();
  g.translate(Math.round(x),Math.round(y));
  g.scale(size,size);
  if(!air){
    g.fillStyle='#100f32a8';g.beginPath();g.ellipse(0,1,18,3,0,0,Math.PI*2);g.fill();
  }
  g.translate(0,hop);
  g.imageSmoothingEnabled=false;
  g.drawImage(sprites.get(key),-52,-60);
  if(avatarImage){
    const width=27*Math.min(1,1/photoAspect),height=27*Math.min(1,photoAspect);
    g.beginPath();g.ellipse(0,-29,width/2,height/2,0,0,Math.PI*2);
    g.strokeStyle='#fff5cd';g.lineWidth=1.5;g.stroke();g.clip();
    g.imageSmoothingEnabled=true;g.drawImage(avatarImage,-width/2,-29-height/2,width,height);
  }
  g.restore();
}
export function drawCharacterIcon(canvas,character) {
  const g=canvas.getContext('2d');
  g.clearRect(0,0,canvas.width,canvas.height);
  avatar(g,41,57,{character,smile:true,size:1});
}
