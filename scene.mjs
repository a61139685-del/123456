import { BOSS_ULTIMATE, PLAYER_X } from './game.mjs?v=15';
import { SPIRITS } from './levels.mjs?v=8';
import { drawWorld } from './world.mjs?v=15';
import { avatar } from './sprites.mjs?v=15';
export { drawCharacterIcon } from './sprites.mjs?v=15';
import { getCharacter } from './characters.mjs?v=7';

const W = 480, H = 255;
const mutedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const restored = { hill: '#90538c', middle: '#4a456d', dark: '#3c3359', bank: '#454065', grass: '#9ae3b7', earth: '#343453', soil: '#49456a', glow: '#fff2bd' };
const palettes = [
  { hill: '#745498', middle: '#423966', dark: '#2c324f', bank: '#273654', grass: '#79c7a7', earth: '#26384d', soil: '#303f61', glow: '#fff1b5' },
  { hill: '#574375', middle: '#302846', dark: '#241d3d', bank: '#362648', grass: '#d388c5', earth: '#29223f', soil: '#3d2b54', glow: '#f9c0e7' },
  { hill: '#754372', middle: '#492943', dark: '#382438', bank: '#503047', grass: '#e696af', earth: '#37263e', soil: '#54344f', glow: '#ffd09e' },
];

function rng(seed) {
  let value = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b) >>> 0;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

const grass = Array.from({ length: 180 }, (_, index) => {
  const random = rng(index * 89 + 75);
  return [random(), random(), random()];
});
const mod = (n, divisor) => ((n % divisor) + divisor) % divisor;
const mix = (a, b, t) => {
  const channel = offset => Math.round(parseInt(a.slice(offset, offset + 2), 16) * (1 - t) + parseInt(b.slice(offset, offset + 2), 16) * t);
  return `rgb(${channel(1)} ${channel(3)} ${channel(5)})`;
};

function rect(g, x, y, w, h, color) {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function polygon(g, color, points) {
  g.fillStyle = color;
  g.beginPath();
  points.forEach(([x, y], i) => i ? g.lineTo(Math.round(x), Math.round(y)) : g.moveTo(Math.round(x), Math.round(y)));
  g.closePath();
  g.fill();
}

function circle(g, x, y, radius, color) {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, radius, 0, Math.PI * 2);
  g.fill();
}

function sparkle(g, x, y, radius, color) {
  polygon(g, color, [[x, y-radius], [x+1, y-1], [x+radius, y], [x+1, y+1], [x, y+radius], [x-1, y+1], [x-radius, y], [x-1, y-1]]);
}

function groundDecor(g,x,y,p,a,b,c) {
  if(c>.64) {
    const height=4+Math.round(a*7);
    rect(g,x,y-height,1,height,p.grass);
    rect(g,x-2,y-4,2,2,p.grass);
    rect(g,x+1,y-6,2,2,p.grass);
    if(a>.25) {
      rect(g,x-2,y-height,5,2,c>.85?'#ff99be':'#fff6c3');
      rect(g,x-1,y-height-1,3,4,c>.85?'#ff99be':'#fff6c3');
      rect(g,x,y-height,1,2,'#ffb74d');
    }
  }
  rect(g,x+3,y-2,2,3,p.grass);
  rect(g,x+5,y-3,1,3,p.grass);
  if(b>.5)rect(g,x+2,y-4,1,3,p.grass);
}

function ledge(g, from, to, y, p, offset) {
  if (to < 0 || from > W) return;
  const start = Math.max(-2, from), end = Math.min(W+2, to);
  const turf=mix(p.grass,'#fffda6',.54), moss=mix(p.grass,p.dark,.35);
  rect(g,start,y,end-start,H-y+2,p.earth);
  rect(g,start,y,end-start,14,p.dark);
  rect(g,start,y,end-start,9,moss);
  rect(g,start,y,end-start,5,p.grass);
  rect(g,start,y,end-start,2,turf);
  for (let x=Math.floor((start+offset)/8)*8-offset; x<end; x+=8) {
    const [a,b,c]=grass[mod(Math.round((x+offset)/8),grass.length)];
    if (x < start || x > end-8) continue;
    const n=2+Math.round(a*4);
    rect(g,x,y+15+b*5,n+1,n,p.soil);
    rect(g,x+4,y+30+c*8,3,3,p.soil);
    rect(g,x,y+7,4,2+b*6,moss);
    rect(g,x+2,y+4,4,a*6,p.grass);
    rect(g,x+5,y+1,2,c*4,turf);
    if (c>.27)groundDecor(g,x+2,y,p,a,b,c);
    if (b>.82) {
      rect(g,x+1,y+7,1,6+c*18,moss);
      rect(g,x+2,y+14,2,2,p.grass);
      rect(g,x,y+10+c*12,2,2,p.grass);
    }
  }
  for (const x of [from,to-2]) if (x>=0 && x<W) rect(g,x,y+3,2,H-y,p.hill);
}

function gem(g,x,y,time) {
  const shine=Math.sin(time*4+x*.02);
  const w=4+Math.round(shine);
  g.save();
  g.translate(Math.round(x),Math.round(y));
  circle(g,0,0,10,'#ffcb573d');
  rect(g,-w,-6,w*2,12,'#933c48');rect(g,-w-1,-4,w*2+2,8,'#933c48');
  rect(g,-w+1,-6,w*2-2,11,'#ff9415');rect(g,-w,-4,w*2,7,'#ffcc34');
  rect(g,-w+1,-6,w*2-2,2,'#ffff9c');rect(g,-w,-4,2,6,'#fff8a4');
  rect(g,-w+2,-3,2,5,'#ff9123');rect(g,0,-2,2,4,'#fff6a7');
  if(shine>.5)sparkle(g,w,-5,3,'#fffdee');
  g.restore();
}

function upperLedge(g, left, right, y, palette, breakable, cracks) {
  if (right < 0 || left > W || cracks >= 1) return;
  const width = right - left;
  const worn = cracks > 0;
  g.save();
  if (worn) g.globalAlpha = 1 - cracks * .53;
  rect(g, left + 3, y + 4, width - 6, 15, '#261d38');
  rect(g, left, y, width, 5, worn ? '#ffc1a0' : palette.grass);
  rect(g, left + 3, y + 6, width - 6, 8, palette.soil);
  for (let x = left + 10; x < right - 4; x += 17) {
    rect(g, x, y + 7, 5, 2, worn ? '#fec69a' : palette.hill);
    polygon(g, palette.bank, [[x - 4, y + 14], [x + 4, y + 14], [x + 1, y + 21]]);
  }
  if (breakable) {
    for (let mark = 0; mark < 3; ++mark) {
      const x = left + width * ((mark + 1) / 4);
      polygon(g, worn ? '#52283e' : '#76476b', [[x, y - 1], [x + 5, y + 5], [x + 1, y + 10],
        [x + 4, y + 15], [x - 2, y + 11], [x + 1, y + 5]]);
    }
  }
  g.restore();
}

function springArt(g, x, y, pad, higher, bright, time) {
  if (x < -42 || x > W + 42) return;
  const springColor = higher ? '#ffe4a0' : '#dab8ff';
  const half = pad.radius / 2;
  rect(g, x - half, y - 3, half * 2, 5, '#422a61');
  rect(g, x - half + 3, y - 4, half * 2 - 6, 2, springColor);
  rect(g, x - 10, y - 9, 20, 3, springColor);
  rect(g, x - 2, y - 6, 4, 2, '#fdf2ff');
  const lift = mutedMotion.matches ? 0 : Math.sin(time * 5) * 2;
  const tip = y - 19 + lift;
  g.save();
  g.globalAlpha = bright ? 1 : .72;
  polygon(g, springColor, [[x, tip - 7], [x + 9, tip + 1], [x + 3, tip + 1],
    [x + 3, tip + 6], [x - 3, tip + 6], [x - 3, tip + 1], [x - 9, tip + 1]]);
  g.restore();
}

function chestArt(g, x, y, opened, time) {
  if (x < -24 || x > W + 24) return;
  const glow = '#ffe69e';
  rect(g,x-13,y-15,26,15,'#392046');
  rect(g, x - 11, y - 12, 22, 12, '#5c3b57');
  rect(g, x - 9, y - 8, 18, 6, opened ? '#7d576b' : '#d18363');
  if (opened) {
    polygon(g, '#986c88', [[x - 11, y - 12], [x - 15, y - 21], [x + 7, y - 21], [x + 11, y - 12]]);
    rect(g, x - 9, y - 12, 18, 3, '#32213a');
  } else {
    rect(g,x-10,y-18,20,5,'#462645');
    rect(g, x - 11, y - 14, 22, 5, '#ee8241');
    rect(g,x-11,y-10,22,2,'#ffb731');
    for(const side of [-1,1]) {
      rect(g,x+side*8-1,y-15,3,13,'#ffb731');
      rect(g,x+side*8-1,y-14,2,4,glow);
      rect(g,x+side*8-1,y-4,3,1,'#ffea89');
    }
    rect(g,x-3,y-11,6,7,'#5d313c');
    rect(g, x - 8, y - 16, 16, 2, glow);
    rect(g, x - 2, y - 11, 4, 6, glow);
    rect(g,x-1,y-9,2,3,'#5d313c');
    sparkle(g, x + 9, y - 22 + Math.sin(time * 4) * 2, 5, glow);
  }
}

function drawUpperRoute(g, quest, camera, palette, time) {
  const { first, balcony, springs, chest, jumpAt } = quest.stage.upper;
  for (const floor of [first, balcony]) {
    upperLedge(g, floor.x / 2 - camera, floor.end / 2 - camera, floor.y / 2,
      palette, floor.kind === 'crumble', quest.crumbleProgress(floor));
  }
  for (const pad of springs) {
    springArt(g, pad.x / 2 - camera, pad.floor.y / 2, pad, pad.floor === first,
      quest.grounded && quest.support === pad.floor && Math.abs(quest.x - pad.x) <= pad.radius, time);
  }
  const arrow = jumpAt / 2 - camera;
  if (springs.length === 1 && quest.crumbleProgress(first) < 1 && arrow > -14 && arrow < W + 14) {
    const y = first.y / 2 - 9;
    polygon(g, '#fff0be', [[arrow - 9, y + 5], [arrow + 2, y - 6], [arrow - 3, y - 6],
      [arrow + 7, y - 9], [arrow + 6, y + 2], [arrow + 5, y - 3], [arrow - 6, y + 8]]);
  }
  chestArt(g, chest.x / 2 - camera, balcony.y / 2, quest.skyChests.has(quest.index), time);
}

function bubbleRing(g, x, y, size, tint) {
  circle(g, x, y, size, '#253652ad');
  g.strokeStyle = tint;
  g.lineWidth = 1.2;
  g.stroke();
  rect(g, x - size * .57, y - size * .68, size * .39, 1, '#f4ffff');
  rect(g, x - size * .67, y - size * .54, 1, size * .22, '#f4ffff');
}

function spiritArt(g, spirit, x, y, time, trapped = false) {
  const bob = Math.sin(time * 5 + x * .04) * 2.7;
  g.save();
  g.translate(Math.round(x), Math.round(y + bob));
  if (trapped) {
    g.globalAlpha = .2;
    circle(g, 0, 0, 25, spirit.tint);
    g.globalAlpha = 1;
    bubbleRing(g, 0, 0, 19, spirit.tint);
    sparkle(g, 15, -12, 5, '#fff6ca');
  } else {
    g.scale(.64, .64);
    sparkle(g, -13, 4, 3, '#fff7cf');
  }
  const fill = spirit.tint;
  const aura=g.createRadialGradient(0,0,5,0,0,20);
  aura.addColorStop(0,fill+'ac');aura.addColorStop(1,fill+'00');
  rect(g,-20,-20,40,40,aura);
  g.strokeStyle='#423058';
  g.lineWidth=2;
  g.lineJoin='round';
  if (spirit.id === 'sprout') {
    polygon(g, fill, [[-10,3],[-8,-6],[-2,-8],[-8,-15],[-3,-15],[2,-11],[5,-15],[10,-15],[6,-8],[10,-5],[12,2],[8,9],[-7,9]]);
    g.stroke();
    rect(g, 0, -11, 2, 6, '#649c92');
  } else if (spirit.id === 'ember') {
    polygon(g, fill, [[-11,4],[-9,-3],[-5,-1],[-3,-10],[3,-15],[4,-8],[10,-5],[13,3],[9,10],[-6,10]]);
    g.stroke();
    rect(g, 4, -7, 2, 3, '#e67ba3');
  } else {
    polygon(g, fill, [[-11,3],[-11,-13],[-4,-9],[4,-8],[12,-12],[10,-4],[12,4],[7,9],[-7,9]]);
    g.stroke();
    rect(g, -8, -7, 2, 3, '#c28b64');
    rect(g, 8, -7, 2, 2, '#c28b64');
  }
  rect(g,-7,-5,4,2,'#ffffffa0');
  rect(g,-5,6,10,2,'#80519d44');
  rect(g,-8,2,3,2,'#f086a0');
  rect(g,6,2,3,2,'#f086a0');
  rect(g, -5, -1, 2, 3, '#423650');
  rect(g, 4, -1, 2, 3, '#423650');
  rect(g, -1, 3, 3, 2, '#654761');
  g.restore();
}

function gateway(g,x,y,level,time) {
  const p = palettes[level];
  g.globalAlpha=.38 + Math.sin(time*3)*.07;
  circle(g,x,y-26,33,p.glow);
  g.globalAlpha=1;
  polygon(g,p.dark,[[x-25,y],[x-25,y-37],[x-18,y-49],[x-9,y-54],[x+11,y-54],[x+21,y-46],[x+25,y-36],[x+25,y]]);
  polygon(g,p.grass,[[x-19,y],[x-19,y-36],[x-12,y-46],[x-4,y-49],[x+9,y-49],[x+17,y-42],[x+20,y-34],[x+20,y]]);
  polygon(g,p.middle,[[x-15,y],[x-15,y-34],[x-9,y-42],[x+9,y-44],[x+16,y-35],[x+16,y]]);
  sparkle(g,x,y-28,9,p.glow);
}

function drawPeer(g, peer, ownX, ownY, camera, time) {
  const x = peer.x / 2 - camera;
  const y = peer.y / 2;
  if (x < -30 || x > W + 28 || y < -15 || y > H + 35) return;
  const visibleX = Math.abs(x-ownX)<30 && Math.abs(y-ownY)<50
    ? ownX + (x>=ownX?36:-36) : x;
  g.save();
  g.globalAlpha=.74;
  avatar(g, visibleX, y, {
    size: .86, time, run: peer.state === 'run' && !mutedMotion.matches,
    air: peer.air === true, boost: peer.boost === true, character: getCharacter(peer.character),
  });
  g.restore();
  rect(g, visibleX - 16, y - 61, 32, 11, '#1c1737e8');
  rect(g, visibleX - 16, y - 51, 32, 1, peer.colors.main);
  g.save();
  g.fillStyle = peer.colors.light;
  g.font = 'bold 8px monospace';
  g.textAlign = 'center';
  g.fillText(`#${peer.label}`, visibleX, y - 53);
  g.restore();
}

function vine(g,x,y,time) {
  for(let i=-2;i<=2;i++){
    const vx=x+i*6;
    const h=31-Math.abs(i)*5;
    polygon(g,'#4d2f5b',[[vx-5,y],[vx-4,y-13],[vx+Math.sin(time*4+i)*3,y-h],[vx+4,y-18],[vx+6,y]]);
    polygon(g,'#b877bc',[[vx-1,y-1],[vx-2,y-17],[vx+1,y-h+5],[vx+2,y-12],[vx+2,y]]);
  }
  for(const dir of [-1,1]) {
    polygon(g,'#6f398a',[[x,y-7],[x+dir*16,y-17],[x+dir*21,y-31],[x+dir*13,y-26]]);
    rect(g,x+dir*16,y-26,3,3,'#ff89cc');
  }
  polygon(g,'#2a1942',[[x-11,y-22],[x,y-34],[x+11,y-22],[x+7,y-8],[x-7,y-8]]);
  rect(g,x-7,y-22,5,4,'#ff486f');rect(g,x+2,y-22,5,4,'#ff486f');
  rect(g,x-5,y-22,2,2,'#ffed8e');rect(g,x+3,y-22,2,2,'#ffed8e');
  rect(g,x-3,y-14,6,2,'#ffc9f2');
}

function flag(g,x,y,active,time) {
  rect(g,x,y-29,2,29,active?'#a4f5d1':'#a597ba');
  rect(g,x-2,y-30,6,2,active?'#f6ffb9':'#e2c8e2');
  const flutter=Math.sin(time*4+x)*2;
  polygon(g,active?'#a6efc4':'#a393b5',[[x+2,y-28],[x+22,y-26+flutter],[x+16,y-20+flutter],[x+2,y-19]]);
}

function bossArt(g,x,y,time,boss) {
  const entrance = boss.phase==='intro' ? Math.min(1,boss.remaining/.75) : 0;
  const bob = mutedMotion.matches?0:Math.sin(time*3)*3;
  const won = boss.phase==='victory';
  y += bob - entrance * (mutedMotion.matches?0:58);
  g.save();
  g.translate(Math.round(x),Math.round(y));
  const halo=g.createRadialGradient(0,0,15,0,0,74);
  halo.addColorStop(0,won?'#ffce9fbb':'#f790c781');
  halo.addColorStop(1,'#ec8da300');
  g.fillStyle=halo;
  g.fillRect(-74,-74,148,148);
  if (!won) {
    for(let i=0;i<4;i++){
      const a=time*.88+i*Math.PI/2;
      const dx=60*Math.cos(a),dy=29*Math.sin(a)+4;
      if(Math.abs(dx)<35)continue;
      g.save();g.translate(dx,dy);g.rotate(Math.sin(a)*.36);
      rect(g,-7,-10,14,20,'#451b47');rect(g,-6,-9,12,18,'#ffcf92');
      rect(g,-5,-8,10,16,'#973766');sparkle(g,0,0,4,'#ffcc8f');
      g.restore();
    }
  }
  polygon(g,'#39213e',[[-25,13],[-43,42],[-22,39],[0,46],[22,39],[43,42],[25,13]]);
  polygon(g,won?'#eec9ad':'#723361',[[-21,13],[-37,38],[-23,32],[0,41],[26,33],[36,38],[21,13]]);
  for (const side of [-1,1]) {
    polygon(g,'#dc7b8d',[[29*side,15],[36*side,34],[19*side,32],[6*side,41]]);
    polygon(g,'#492452',[[21*side,27],[39*side,0],[22*side,5]]);
    rect(g,side*17,28,5,3,'#ffcc65');
  }
  const face = [[-25,-24],[-19,-31],[19,-31],[25,-24],[25,19],[18,27],[-18,27],[-25,19]];
  polygon(g,'#36243f',face.map(([px,py])=>[px*1.15,py*1.08]));
  polygon(g,won?'#ffe0a9':'#fff0d9',face);
  polygon(g,'#e89886',[[18,-28],[25,-24],[25,19],[18,27],[-18,27],[-22,21],[15,21],[20,16],[20,-23]]);
  rect(g,-22,-21,40,2,'#fffef6');
  rect(g,-22,-21,2,35,'#fffef6');
  for(const side of [-1,1]) {
    const dx=side*16;
    polygon(g,'#b93660',[[dx,-17],[dx-3,-13],[dx,-9],[dx+3,-13]]);
    rect(g,side*12-6,-7,11,2,'#9c6276');
  }
  rect(g,-8,28,16,3,'#fbc06d');
  sparkle(g,0,31,7,'#421a45');sparkle(g,0,31,5,'#ffdc83');
  rect(g,-17,-5,7,3,'#4a2b50');
  rect(g,10,-5,7,3,'#4a2b50');
  if(won){
    rect(g,-8,8,16,2,'#80546f');
    rect(g,-5,10,10,2,'#80546f');
    rect(g,-16,3,5,3,'#ef9ba5');
    rect(g,11,3,5,3,'#ef9ba5');
  } else {
    rect(g,-9,9,18,3,'#6a3d68');
    if(boss.phase==='point'||boss.phase==='miss') rect(g,-10,-11,21,2,'#ffa7bd');
  }
  polygon(g,'#eac67f',[[-20,-30],[-24,-46],[-11,-40],[0,-49],[10,-40],[24,-46],[19,-30]]);
  polygon(g,'#fff1b5',[[-19,-32],[-21,-42],[-10,-37],[0,-45],[9,-37],[20,-42],[17,-32]]);
  rect(g,-21,-33,42,5,'#652646');
  rect(g,-19,-33,38,3,'#ffba33');
  for (const dx of [-23,0,23]){
    const dy=dx?-47:-50;
    circle(g,dx,dy,3.5,'#733352');circle(g,dx,dy,2.5,'#ffd964');
    rect(g,dx-1,dy-1,2,2,'#fffda6');
  }
  sparkle(g,0,-37,7,'#ad485a');sparkle(g,0,-37,4,'#ff67a9');
  if (boss.phase==='prompt') {
    g.save();
    g.translate(36,-8);
    g.rotate(.20);
    rect(g,-10,-13,19,26,'#713c68');
    rect(g,-8,-11,15,22,'#fce7ec');
    sparkle(g,-.5,0,5,'#bb5681');
    g.restore();
  }
  g.restore();
}

function drawBossStarBurst(g, burst, bossX, playerX, playerY, time) {
  const { stars, firstArrival, interval } = BOSS_ULTIMATE;
  const release = Math.min(1, burst.elapsed / .45);
  const spread = mutedMotion.matches ? 1 : 1 - (1 - release) ** 3;
  for (let index = burst.collected; index < stars; index++) {
    const angle = index * 2.399963;
    const radius = 26 + (index * 13) % 91;
    const x = bossX + Math.cos(angle) * radius * spread;
    const y = 145 + Math.sin(angle) * radius * .65 * spread;
    const arrival = firstArrival + index * interval;
    const approach = mutedMotion.matches ? 0 : Math.max(0, 1 - (arrival - burst.elapsed) / .67) ** 2;
    const coinX = x + (playerX - x) * approach;
    const coinY = y + (playerY - y) * approach - 24 * Math.sin(Math.PI * approach);
    gem(g, coinX, coinY, time + index * .12);
  }
}

function effects(g,quest,camera,player,bossX) {
  for (const effect of quest.fx) {
    const fraction=effect.age/effect.time;
    const x=effect.x/2-camera, y=effect.y/2;
    g.globalAlpha=1-fraction*.84;
    if (effect.kind==='beam') {
      const reach=Math.max(15,(bossX-player)*Math.min(1,fraction*5));
      if(!mutedMotion.matches) {
        for(let i=0;i<4;i++) rect(g,player+12,y-12+i*5,reach,8,'#90fdd530');
      }
      rect(g,player+14,y-4,reach,8,'#91f7d0');
      rect(g,player+16,y-2,reach-3,4,'#f6ffe0');
      sparkle(g,player+17+reach,y,12,'#e9ffbc');
    } else if (effect.kind === 'ultimate') {
      if (mutedMotion.matches) continue;
      g.strokeStyle = '#b6ffe5';
      g.lineWidth = 4 * (1 - fraction) + 1;
      g.beginPath();
      g.arc(x, y, 20 + fraction * W, 0, Math.PI * 2);
      g.stroke();
      for (let i = 0; i < 18; i++) {
        const angle = i * Math.PI / 9;
        const distance = fraction * (70 + (i % 4) * 24) + 12;
        sparkle(g, x + Math.cos(angle) * distance, y + Math.sin(angle) * distance, 2 + i % 4, '#fff3bb');
      }
    } else if(effect.kind==='gain') {
      g.save();
      g.fillStyle='#ffe791';g.lineWidth=2.4;g.strokeStyle='#412446';
      g.font='bold 11px "Space Grotesk",sans-serif';
      const up=mutedMotion.matches?0:18*fraction;
      g.strokeText('+'+effect.points,x,y-up);g.fillText('+'+effect.points,x,y-up);
      g.restore();
    } else if(effect.kind==='enemy'){
      const px=bossX+(player-bossX)*Math.min(1,fraction*1.6);
      rect(g,px-4,y+fraction*34,9,12,'#fff2da');
      rect(g,px-2,y+fraction*34+3,5,5,'#bb5a83');
    } else {
      const final=effect.kind==='final';
      const palette=effect.kind==='hurt'?['#ff8ab5','#fff1fb']:['#fff0a6','#a9ffe0','#f0b6ef'];
      const broad = ['combo', 'rescue', 'shield', 'spring', 'chest'].includes(effect.kind);
      const count=final?27:broad?17:7;
      for(let i=0;i<count;i++){
        const angle=i*2.399;
        const distance=(final?86:broad?34:22)*fraction+(i%3)*3;
        sparkle(g,x+Math.cos(angle)*distance,y+Math.sin(angle)*distance*(final?.8:.65),final?2+i%3:1+i%3,palette[i%palette.length]);
      }
    }
  }
  g.globalAlpha=1;
}

export function stagePreview(canvas,level) {
  const g=canvas.getContext('2d');
  g.imageSmoothingEnabled=false;
  g.translate(-230,-42);
  drawWorld(g,level,0,1);
}

function cover(g,quest,time,mobile) {
  g.save();
  if(mobile) g.translate(-279,0);
  drawWorld(g,0,0,time,true);
  const p=palettes[0];
  ledge(g,0,480,206,p,0);
  g.save();g.translate(448,0);ledge(g,-2,250,206,p,448);g.restore();
  const x=mobile?498:480, y=(mobile?149:177)+Math.sin(time*2.6)*3;
  for (let i=0;i<20;i++) {
    const phase=mod(time*.29+i*.173,1);
    const a=x-58-125*phase, b=y-31-18*Math.sin(phase*3.5)+phase*73+grass[i][1]*18;
    g.globalAlpha=1-phase;
    sparkle(g,a,b,2+i%4,i%2?'#fff8b6':'#adfff3');
  }
  g.globalAlpha=1;
  const scale=mobile?1.48:2.04;
  g.fillStyle='#10183682'; g.beginPath(); g.ellipse(x,208,32,3,0,0,Math.PI*2);g.fill();
  avatar(g,x,y,{size:scale,time,air:true,smile:true,character:quest.character});
  for (const [i,dx,dy] of [[0,-76,-94],[1,66,-116],[2,97,-59]]) {
    g.save();g.translate(x+(mobile?[-43,29,41][i]:dx),y+(mobile?[-66,-100,-21][i]:dy));
    g.scale(mobile?1.33:1.94,mobile?1.33:1.94);
    spiritArt(g,SPIRITS[i],0,0,time+i);g.restore();
  }
  for(const [dx,dy] of [[-96,-74],[67,-23],[94,-95],[-30,-122],[-56,2],[116,-40]]){
    sparkle(g,x+dx,y+dy,4+Math.sin(dx+time*3)*1.6,'#fff8b2');
  }
  g.restore();
}

export class Scene {
  constructor(canvas) {
    this.canvas=canvas;
    this.compact=matchMedia('(max-width:650px)');
    this.g = canvas.getContext('2d', { alpha: false });
    this.g.setTransform(2,0,0,2,0,0);
    this.photo = null;
    this.photoAspect = 1;
    new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) this.photoAspect = (width / height) / (canvas.width / canvas.height);
    }).observe(canvas);
  }

  draw(quest,time,landing,peers=[]) {
    const g=this.g;
    const mobile=landing && this.compact.matches;
    const w=landing?(mobile?320:640):W, h=landing?240:H;
    if(this.canvas.width!==2*w) {
      this.canvas.width=2*w; this.canvas.height=2*h;
      g.setTransform(2,0,0,2,0,0);
    }
    if(landing) {cover(g,quest,time,mobile);return;}
    const player=PLAYER_X/2;
    const level=quest.index;
    const won=quest.boss?.phase==='victory' || quest.state==='victory';
    const p=won?restored:palettes[level];
    const camera=quest.x/2-player;
    const bump=quest.boss?.phase==='intro'&&quest.boss.remaining<.75&&!mutedMotion.matches?Math.sin(time*65)*quest.boss.remaining*1.8:0;
    g.save();
    g.translate(Math.round(bump),0);
    drawWorld(g,won?3:level,camera,time);
    for(const platform of quest.stage.platforms) {
      ledge(g,platform.x/2-camera,platform.end/2-camera,platform.y/2,p,camera);
    }
    for (const bridge of quest.bridges) {
      upperLedge(g, bridge.x / 2 - camera, bridge.end / 2 - camera, bridge.y / 2,
        { ...p, grass: '#a9f9df', soil: '#486c83', hill: '#e6ffd6' }, false, 0);
    }
    if (quest.stage.upper) drawUpperRoute(g, quest, camera, p, time);
    for(const item of quest.stage.flags){
      const x=item.x/2-camera;
      if(x>-26&&x<W+26) flag(g,x,item.y/2,item.index<=quest.checkpoint.index,time);
    }
    for(const item of quest.stage.gems) {
      const x=item.x/2-camera;
      if (x > -10 && x < W + 10 && !quest.collected.has(item.id)) {
        const y = item.y / 2 + Math.sin(time * 4 + x * .05) * 1.7;
        if (item.ultimate) sparkle(g, x, y, 7, '#b0ffe9');
        else gem(g, x, y, time);
      }
    }
    for(const item of quest.stage.vines) {
      const x=item.x/2-camera;
      if(x>-25&&x<W+25&&!quest.cleared.has(item.id)) vine(g,x,item.y/2,time);
    }
    const spirit = quest.stage.spirit;
    const spiritX = spirit.x / 2 - camera;
    if (!quest.boss && spiritX > -28 && spiritX < W + 28 && !quest.savedSpirits.has(spirit.id)) {
      spiritArt(g, spirit, spiritX, spirit.y / 2, time, true);
    }
    if (!quest.boss) {
      const exit=quest.stage.exit/2-camera;
      if(exit<W+30) gateway(g,exit,209,level,time);
    }
    for(const wave of quest.waves) {
      const x=wave.x/2-camera;
      g.globalAlpha=Math.min(1,wave.life*3);
      const y=wave.y/2;
      rect(g,x-13,y-2,16,4,wave.combo?'#f5baef':'#7bdab2');
      sparkle(g,x,y,wave.combo?15:11,wave.combo?'#fff0b3':'#d1ffe1');
      g.globalAlpha=1;
    }
    const boost=quest.inputs.tilt;
    if(boost&&!quest.boss&&!mutedMotion.matches){
      for(let i=0;i<8;i++){
        const x=mod(grass[i][0]*480-time*175,480);
        rect(g,x,134+grass[i][1]*95,12+grass[i][2]*23,1,'#dcfff45a');
      }
    }
    if(boost&&!mutedMotion.matches&&!quest.boss) {
      for(let i=0;i<12;i++){
        const f=mod(i/12+time*1.8,1);
        g.globalAlpha=(1-f)*.74;
        sparkle(g,player-18-f*65,quest.y/2-10-grass[i][1]*17,2+i%3,quest.character.colors.scarf);
      }
      g.globalAlpha=1;
    }
    for (const peer of peers) drawPeer(g, peer, player, quest.y/2, camera, time);
    const bossX=player+180;
    SPIRITS.filter(spirit => quest.savedSpirits.has(spirit.id)).forEach((companion, index) => {
      const x = won ? bossX - 75 + index * 75 : player - 34 - index * 17;
      const y = won ? 117 - (index % 2) * 22 : quest.y / 2 - 29 + (index % 2) * 12;
      spiritArt(g, companion, x, y, time + index * .7);
    });
    if (quest.shields > 0 && !won) bubbleRing(g, player, quest.y / 2 - 23, 26, '#b3fff280');
    if (quest.state==='run' && quest.grounded && quest.support?.gap>0) {
      const dist=quest.support.end-quest.x;
      if(dist<350 && dist>=0){
        const edge=player+dist/2;
        const color=quest.support.gap>175?'#ffe477':'#a1ffe6';
        rect(g,edge-25,quest.y/2,25,3,color);
        for(let i=0;i<(quest.support.gap>175?2:1);i++){
          const y=quest.y/2+9+i*6;
          polygon(g,color,[[edge-19,y+4],[edge-12,y-1],[edge-5,y+4],[edge-5,y+7],[edge-12,y+2],[edge-19,y+7]]);
        }
      }
    }
    if(quest.invincible<=0||mutedMotion.matches||Math.floor(time*12)%2===0){
      avatar(g,player,quest.y/2,{time,run:quest.state==='run'&&!mutedMotion.matches,air:!quest.grounded,boost,
        smile:quest.inputs.smile,avatarImage:this.photo,photoAspect:this.photoAspect,character:quest.character});
    }
    const burst = quest.boss?.starBurst;
    if (quest.boss && (!burst || burst.elapsed < .16)) bossArt(g,bossX,145,time,quest.boss);
    effects(g,quest,camera,player,bossX);
    if (burst) drawBossStarBurst(g, burst, bossX, player, quest.y / 2 - 24, time);
    g.restore();
  }
}
