import { BOSS_ULTIMATE, PLAYER_X } from './game.mjs?v=13';
import { SPIRITS } from './levels.mjs?v=8';
import { getCharacter } from './characters.mjs?v=7';

const W = 480, H = 255;
const mutedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const restored = { sky: ['#3b356e', '#705396', '#d780a5', '#ffc194'], hill: '#90538c', far: '#b26a91', peak: '#f2a4a2', middle: '#4a456d', dark: '#3c3359', bank: '#454065', grass: '#9ae3b7', earth: '#343453', soil: '#49456a', glow: '#fff2bd' };
const palettes = [
  { sky: ['#35305f', '#64509a', '#ba83bd', '#f1ad9e'], hill: '#745498', far: '#9d73a9', peak: '#cf9cce', middle: '#423966', dark: '#2c324f', bank: '#273654', grass: '#79c7a7', earth: '#26384d', soil: '#303f61', glow: '#fff1b5' },
  { sky: ['#211e40', '#43386d', '#775393', '#ba78ab'], hill: '#574375', far: '#765a90', peak: '#a986b1', middle: '#302846', dark: '#241d3d', bank: '#362648', grass: '#d388c5', earth: '#29223f', soil: '#3d2b54', glow: '#f9c0e7' },
  { sky: ['#221c36', '#58345c', '#a1557f', '#f28f88'], hill: '#754372', far: '#a45b86', peak: '#e08699', middle: '#492943', dark: '#382438', bank: '#503047', grass: '#e696af', earth: '#37263e', soil: '#54344f', glow: '#ffd09e' },
];

function rng(seed) {
  let value = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b) >>> 0;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

const stars = Array.from({ length: 45 }, (_, index) => {
  const random = rng(index + 1717);
  return [random() * W, 5 + random() * 110, random()];
});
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

function mountain(g, x, y, w, h, color, shade) {
  const points = [[x, y], [x+w*.18, y-h*.38], [x+w*.26,y-h*.35], [x+w*.45,y-h*.82], [x+w*.51,y-h], [x+w*.56,y-h*.95], [x+w*.7,y-h*.64], [x+w*.75,y-h*.66], [x+w,y]];
  polygon(g, color, points);
  polygon(g, shade, [[x+w*.15,y-h*.28],[x+w*.45,y-h*.82],[x+w*.51,y-h],[x+w*.56,y-h*.95],[x+w*.7,y-h*.64],[x+w*.75,y-h*.66],[x+w*.9,y-h*.22],[x+w*.68,y-h*.42],[x+w*.52,y-h*.64],[x+w*.48,y-h*.63],[x+w*.41,y-h*.45],[x+w*.41,y-h*.52],[x+w*.31,y-h*.34],[x+w*.27,y-h*.42]]);
}

function cloud(g, x, y, w, colors) {
  polygon(g, colors[0], [[x,y+8],[x+w*.13,y+8],[x+w*.19,y+4],[x+w*.32,y+5],[x+w*.42,y],[x+w*.62,y],[x+w*.66,y+5],[x+w*.82,y+5],[x+w*.86,y+9],[x+w,y+10],[x+w*.71,y+14],[x+w*.08,y+13]]);
  rect(g, x+w*.22, y+13, w*.56, 2, colors[1]);
}

function tree(g, x, y, h, color, light, dead) {
  const w = h * .29;
  if (dead) {
    polygon(g, color, [[x-w*.3,y],[x-w*.15,y-h*.57],[x-w*.7,y-h*.66],[x-w,y-h*.92],[x-w*.85,y-h*.92],[x-w*.54,y-h*.73],[x-w*.12,y-h*.68],[x,y-h],[x+w*.2,y-h],[x+w*.14,y-h*.49],[x+w*.7,y-h*.75],[x+w*.86,y-h*.73],[x+w*.53,y-h*.51],[x+w*.18,y-h*.36],[x+w*.34,y]]);
    rect(g, x + 1, y - h*.32, 2, h*.22, light);
    return;
  }
  rect(g, x-2, y-h*.50, 4, h*.50, color);
  for (let row = 0; row < 3; row++) {
    const top = y - h + row * h * .18;
    const span = w * (.55 + row * .18);
    polygon(g, color, [[x-1,top],[x+2,top],[x+span*.57,top+h*.16],[x+span,top+h*.29],[x+span*.42,top+h*.32],[x-span,top+h*.30],[x-span*.7,top+h*.19]]);
    if (row < 2) rect(g, x+.5, top+h*.14, span*.25, 2, light);
  }
}

function castle(g, x, y, size, color, shade, light) {
  rect(g, x+10*size, y-43*size, 82*size, 43*size, color);
  for (const dx of [18, 27, 37, 55, 65, 76]) rect(g, x+dx*size,y-48*size,6*size,5*size,color);
  // Tower coordinates share one scale with the keep.
  const scaledTower = (dx, height, width) => {
    g.save();
    g.translate(x + dx * size, y);
    g.scale(size, size);
    rect(g, 0,-height,width,height,color);
    rect(g,width*.67,-height,width*.33,height,shade);
    polygon(g,shade,[[-4,-height],[width/2,-height-23],[width+4,-height]]);
    rect(g,width/2,-height-30,1,9,shade);
    rect(g,width/2+1,-height-30,8,4,light);
    rect(g,width*.3,-height*.67,3,8,light);
    g.restore();
  };
  scaledTower(7,49,15);
  scaledTower(33,66,23);
  scaledTower(67,54,16);
  rect(g, x+41*size,y-18*size,15*size,18*size,shade);
  circle(g, x+48.5*size,y-17*size,7.5*size,shade);
}

function landscape(g, level, camera, time, hero, won) {
  const p = won ? restored : palettes[level];
  const sky = g.createLinearGradient(0, 0, 0, 219);
  p.sky.forEach((color, index) => sky.addColorStop(index / (p.sky.length-1), color));
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);

  for (const [x, y, weight] of stars) {
    const px = mod(x - camera * .045, W);
    const strength = .24 + weight * .5 + Math.sin(time * 1.2 + x) * .12;
    g.globalAlpha = strength;
    if (weight > .9) sparkle(g, px, y, 2, '#f4e5ff');
    else rect(g, px, y, 1, 1, '#f4e5ff');
  }
  g.globalAlpha = 1;

  const orbX = hero ? 374 : 358;
  const orbY = hero ? 85 : 75;
  const orb = g.createRadialGradient(orbX, orbY, 18, orbX, orbY, 84);
  orb.addColorStop(0, '#ffe4b28a');
  orb.addColorStop(1, '#ffe4b200');
  g.fillStyle = orb;
  g.fillRect(orbX-84,orbY-84,168,168);
  circle(g, orbX, orbY, hero ? 43 : 35, p.glow);
  g.save();
  g.beginPath();
  g.arc(orbX, orbY, hero ? 43 : 35, 0, Math.PI * 2);
  g.clip();
  for (let i=0; i<8; i++) rect(g, orbX-45, orbY+8+i*4, 90, i%3===0?2:1, '#c27db333');
  rect(g, orbX-42, orbY+28, 84, 15, '#dc8aa32d');
  g.restore();

  const distant = camera * .2;
  for (let index=-1; index<5; index++) {
    const x = index * 144 - mod(distant, 144);
    const random = rng(index + 45);
    mountain(g, x-36, 187, 220, 52+random()*36, p.far, p.peak);
  }
  const hills = [];
  for (let x=-8; x<=W+8; x+=6) {
    const phase = (x + distant * 1.2);
    hills.push([x, 174+Math.sin(phase*.022)*11+Math.cos(phase*.055)*5]);
  }
  hills.push([W+8,H],[-8,H]);
  polygon(g, p.hill, hills);

  if (hero || level === 2) castle(g, hero ? 276 : 280, 178, hero ? .79 : 1.36, p.hill, mix(p.hill,p.dark,.37), '#ffcda8');
  const cloudSpeed = mutedMotion.matches ? 0 : time*3.3;
  cloud(g, mod(410-cloudSpeed-distant*.23,585)-45, 101, 96, ['#ead4eb66','#eed8ee2b']);
  cloud(g, mod(139-cloudSpeed*.53-distant*.34,585)-45, 102, 119, ['#c7a1d267','#c7a1d230']);
  cloud(g, mod(274-cloudSpeed*.64-distant*.18,585)-45, 51, 51, ['#ddbbe450','#ddbbe430']);

  const middle = camera * .5;
  for (let x=-40, i=0; x<W+45; x+=12,i++) {
    const jitter = (Math.floor(middle/12)+i) * 171;
    const random = rng(jitter);
    const px = x-mod(middle,12)+random()*9;
    const py = 201 + Math.sin((px+middle)*.029)*4;
    tree(g, px, py, 18 + random()*30, p.middle, mix(p.middle,p.hill,.36), level !== 0 && random()>.3);
  }

  const banks = [];
  for (let x=-9; x<=W+9; x+=6) {
    const phase = x + camera*.61;
    banks.push([x, 205+Math.sin(phase*.049)*6+Math.cos(phase*.017)*5]);
  }
  banks.push([W+9,H],[-9,H]);
  polygon(g, p.bank, banks);

  if (hero) {
    for (const [x,y,h] of [[9,205,106],[26,204,72],[445,210,50],[464,214,84],[484,214,106]]) {
      tree(g,x,y,h,p.dark,mix(p.dark,p.grass,.16),false);
    }
  }

  for (let i=0; i<17; i++) {
    const [a,b,c] = grass[i+130];
    const x = mod(a*W - time*(mutedMotion.matches?0:2+c*3) - middle*.3,W);
    const y = 125+b*79+Math.sin(time*1.8+i)*2;
    g.globalAlpha = .33 + (Math.sin(time*1.9+i)+1)*.19;
    sparkle(g,x,y,c>.65?3:2,won?'#ffe7a9':p.glow);
  }
  g.globalAlpha = 1;
}

function ledge(g, from, to, y, p, offset) {
  if (to < 0 || from > W) return;
  const start = Math.max(-2, from), end = Math.min(W+2, to);
  rect(g,start,y,end-start,H-y+2,p.earth);
  rect(g,start,y,end-start,4,p.grass);
  rect(g,start,y+4,end-start,3,mix(p.grass,p.dark,.47));
  rect(g,start,y+8,end-start,1,p.soil);
  if (from>=0) rect(g,from,y+6,2,H-y,p.soil);
  if (to<W) rect(g,to-2,y+4,2,H-y,p.soil);
  for (let x=Math.floor((start+offset)/10)*10-offset; x<end; x+=10) {
    const [a,b,c]=grass[mod(Math.round((x+offset)/10),grass.length)];
    if (x < start+2 || x > end-7) continue;
    rect(g,x+a*4,y+12+b*21,3+Math.round(c*5),2,p.soil);
    if (b>.51) rect(g,x+3,y+6,2,3+Math.round(a*6),mix(p.grass,p.dark,.49));
    if (c>.73) {
      rect(g,x+4,y-4,1,4,p.grass);
      if (a>.4) rect(g,x+3,y-5,3,2,c>.86?'#ffd19b':'#ffaabd');
    }
  }
}

function gem(g,x,y, time) {
  g.globalAlpha=.25;
  circle(g,x,y,8,'#ffd78e');
  g.globalAlpha=1;
  const half=2.8+Math.abs(Math.sin(time*3+x*.02))*1.6;
  polygon(g,'#fff3bb',[[x,y-6],[x+half,y-1],[x,y+5],[x-half,y-1]]);
  polygon(g,'#f7b762',[[x,y-5],[x+half,y-1],[x,y+5],[x+1,y]]);
  rect(g,x-1,y-2,1,2,'#fff8e0');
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
  rect(g, x - 11, y - 12, 22, 12, '#5c3b57');
  rect(g, x - 9, y - 8, 18, 6, opened ? '#7d576b' : '#d18363');
  if (opened) {
    polygon(g, '#986c88', [[x - 11, y - 12], [x - 15, y - 21], [x + 7, y - 21], [x + 11, y - 12]]);
    rect(g, x - 9, y - 12, 18, 3, '#32213a');
  } else {
    rect(g, x - 11, y - 14, 22, 5, '#f0a774');
    rect(g, x - 8, y - 16, 16, 2, glow);
    rect(g, x - 2, y - 11, 4, 6, glow);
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
  if (spirit.id === 'sprout') {
    polygon(g, fill, [[-10,3],[-8,-6],[-2,-8],[-8,-15],[-3,-15],[2,-11],[5,-15],[10,-15],[6,-8],[10,-5],[12,2],[8,9],[-7,9]]);
    rect(g, 0, -11, 2, 6, '#649c92');
  } else if (spirit.id === 'ember') {
    polygon(g, fill, [[-11,4],[-9,-3],[-5,-1],[-3,-10],[3,-15],[4,-8],[10,-5],[13,3],[9,10],[-6,10]]);
    rect(g, 4, -7, 2, 3, '#e67ba3');
  } else {
    polygon(g, fill, [[-11,3],[-11,-13],[-4,-9],[4,-8],[12,-12],[10,-4],[12,4],[7,9],[-7,9]]);
    rect(g, -8, -7, 2, 3, '#c28b64');
    rect(g, 8, -7, 2, 2, '#c28b64');
  }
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

const ANIMAL_INK = '#30304a';
const DEFAULT_CHARACTER = getCharacter();

function animalSilhouette(g, { id, colors }, flow) {
  if (id === 'fox') {
    polygon(g, ANIMAL_INK, [[-10,-17],[-29,-27],[-40,-18],[-34,-8],[-22,-4],[-8,-10]]);
    polygon(g, colors.main, [[-10,-16],[-29,-25],[-38,-18],[-33,-10],[-22,-6],[-9,-11]]);
    polygon(g, colors.light, [[-29,-25],[-38,-18],[-33,-10],[-30,-14],[-32,-16],[-28,-19]]);
    for (const side of [-1, 1]) {
      polygon(g, ANIMAL_INK, [[4*side,-38],[16*side,-55],[19*side,-37]]);
      polygon(g, colors.main, [[7*side,-39],[15*side,-51],[17*side,-38]]);
      polygon(g, '#e98396', [[10*side,-39],[15*side,-47],[16*side,-38]]);
    }
    return;
  }

  if (id === 'monkey' || id === 'cheetah') {
    g.beginPath();
    g.moveTo(-11, -12);
    g.bezierCurveTo(-20, -1, -37, -6, -36, -17 + flow);
    if (id === 'monkey') g.bezierCurveTo(-36, -29 + flow, -23, -26 + flow, -26, -19 + flow);
    g.lineCap = 'round';
    g.lineWidth = 7;
    g.strokeStyle = ANIMAL_INK;
    g.stroke();
    g.lineWidth = 4;
    g.strokeStyle = colors.main;
    g.stroke();
    if (id === 'cheetah') {
      circle(g,-28,-8,1.7,ANIMAL_INK);
      circle(g,-33,-11,1.7,ANIMAL_INK);
      circle(g,-36,-17+flow,2.4,colors.light);
    }
  } else {
    circle(g,-16,-10,6,ANIMAL_INK);
    circle(g,-16,-10,4,colors.main);
  }

  const earX = id === 'monkey' ? 18 : 12;
  const earY = id === 'monkey' ? -32 : -42;
  const radius = id === 'cheetah' ? 6 : 8;
  for (const side of [-1, 1]) {
    circle(g,earX*side,earY,radius,ANIMAL_INK);
    circle(g,earX*side,earY,radius-1.5,colors.main);
    circle(g,earX*side,earY,radius-3.5,colors.light);
  }
  if (id === 'monkey') {
    polygon(g,colors.main,[[-7,-40],[-5,-46],[-1,-43],[4,-47],[4,-40]]);
  }
}

function avatar(g,x,y,{ size=1,time=0,run=false,air=false,boost=false,smile=false,avatarImage=null,photoAspect=1,character=DEFAULT_CHARACTER }={}) {
  const { id, colors } = character;
  const hop = run && !air ? Math.sin(time*(boost?25:17))*1.7 : 0;
  g.save();
  g.translate(Math.round(x),Math.round(y+hop));
  g.scale(size,size);
  if (!air) {
    g.globalAlpha=.54;
    g.fillStyle='#172438';
    g.beginPath();
    g.ellipse(-1,2,17,3,0,0,Math.PI*2);
    g.fill();
    g.globalAlpha=1;
  }
  const flow = Math.sin(time*8);
  animalSilhouette(g, character, flow);
  polygon(g,ANIMAL_INK,[[-8,-15],[-23-(boost?8:0),-17+flow],[-22,-10+flow],[-8,-9]]);
  polygon(g,colors.scarf,[[-10,-13],[-22-(boost?7:0),-15+flow],[-21,-12+flow],[-8,-10]]);
  rect(g, run ? -11+flow*3 : -11,-6,9,8,ANIMAL_INK);
  rect(g, run ? 3-flow*4 : 3,-6-(air?3:0),9,8,ANIMAL_INK);
  rect(g, run ? -11+flow*3 : -11,-2,8,3,colors.main);
  rect(g, run ? 3-flow*4 : 3,-2-(air?3:0),8,3,colors.main);
  const body=[[-13,-39],[-8,-43],[8,-43],[14,-39],[17,-33],[17,-15],[12,-8],[4,-5],[-7,-6],[-14,-10],[-18,-18],[-18,-33]];
  polygon(g,'#213452',body.map(([px,py])=>[px*1.12,py-1]));
  polygon(g,colors.main,body);
  if (id === 'fox') {
    polygon(g, colors.light, [[-17,-30],[-8,-25],[0,-29],[9,-25],[16,-30],[13,-17],[6,-12],[-6,-12],[-13,-17]]);
  } else if (id === 'monkey') {
    polygon(g, colors.light, [[-14,-27],[-11,-37],[-6,-39],[0,-35],[6,-39],[11,-37],[14,-27],[11,-16],[4,-13],[-5,-13],[-12,-17]]);
  } else {
    g.fillStyle = colors.light;
    g.beginPath();
    g.ellipse(0,-22,11,8,0,0,Math.PI*2);
    g.fill();
  }
  if (id === 'cheetah') {
    for (const [px,py] of [[-10,-37],[-4,-39],[3,-36],[12,-36],[-15,-28],[14,-28],[-14,-19],[14,-18]]) {
      circle(g,px,py,1.5,ANIMAL_INK);
    }
  }
  if (avatarImage) {
    const width = 27 * Math.min(1, 1 / photoAspect);
    const height = 27 * Math.min(1, photoAspect);
    g.save();
    g.beginPath();
    g.ellipse(0,-27,width/2,height/2,0,0,Math.PI*2);
    g.clip();
    g.imageSmoothingEnabled=true;
    g.drawImage(avatarImage,-width/2,-27-height/2,width,height);
    g.restore();
  } else {
    const blink = !smile && mod(time,4.7)>4.54;
    rect(g,-7,-31,3,blink?1:5,'#253449');
    rect(g,5,-31,3,blink?1:5,'#253449');
    if (id === 'cheetah') {
      rect(g,-8,-26,2,4,ANIMAL_INK);
      rect(g,7,-26,2,4,ANIMAL_INK);
    }
    rect(g,-11,-24,4,2,'#f3a5ab');
    rect(g,9,-24,4,2,'#f3a5ab');
    if (smile) polygon(g,'#34435a',[[-4,-25],[5,-25],[3,-21],[-1,-20],[-4,-22]]);
    else {
      rect(g,-2,-23,4,2,'#34435a');
      rect(g,-3,-24,1,1,'#34435a');
      rect(g,2,-24,1,1,'#34435a');
    }
    if (id !== 'monkey') rect(g,-2,-25,4,2,ANIMAL_INK);
  }
  rect(g,-10,-13,17,4,colors.scarf);
  rect(g,-10,-10,17,2,ANIMAL_INK);
  circle(g,6,-10,2,'#ffde9e');
  g.restore();
}

export function drawCharacterIcon(canvas, character) {
  const context = canvas.getContext('2d');
  context.clearRect(0, 0, canvas.width, canvas.height);
  avatar(context, 40, 58, { size: .95, time: 1, smile: true, character });
}

function drawPeer(g, peer, ownX, camera, time) {
  const x = peer.x / 2 - camera;
  const y = peer.y / 2;
  if (x < -30 || x > W + 28 || y < -15 || y > H + 35) return;
  const visibleX = Math.abs(x - ownX) < 13 ? ownX + 16 : x;
  avatar(g, visibleX, y, {
    size: .86, time, run: peer.state === 'run' && !mutedMotion.matches,
    air: peer.air === true, boost: peer.boost === true, character: getCharacter(peer.character),
  });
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
  sparkle(g,x,y-24,6,'#ffc5e8');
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
  polygon(g,'#39213e',[[-25,13],[-43,42],[-22,39],[0,46],[22,39],[43,42],[25,13]]);
  polygon(g,won?'#eec9ad':'#723361',[[-21,13],[-37,38],[-23,32],[0,41],[26,33],[36,38],[21,13]]);
  const face = [[-25,-24],[-19,-31],[19,-31],[25,-24],[25,19],[18,27],[-18,27],[-25,19]];
  polygon(g,'#36243f',face.map(([px,py])=>[px*1.15,py*1.08]));
  polygon(g,won?'#ffe0a9':'#fff0d9',face);
  rect(g,-22,-21,43,2,won?'#fff5cc':'#fffcf1');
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
  sparkle(g,0,-37,4,'#f9a1c9');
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

export class Scene {
  constructor(canvas) {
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
    const player=PLAYER_X/2;
    const home=landing;
    const level=home?0:quest.index;
    const won=quest.boss?.phase==='victory' || quest.state==='victory';
    const p=won?restored:palettes[level];
    const camera=home?0:quest.x/2-player;
    const bump=quest.boss?.phase==='intro'&&quest.boss.remaining<.75&&!mutedMotion.matches?Math.sin(time*65)*quest.boss.remaining*1.8:0;
    g.save();
    g.translate(Math.round(bump),0);
    landscape(g,level,camera,time,home,won);
    if(home){
      ledge(g,0,480,209,p,0);
      ledge(g,293,481,202,p,0);
      rect(g,0,235,480,20,'#232b4980');
      for(const [x,y] of [[303,190],[414,177],[397,190],[430,159]]) gem(g,x,y,time);
      sparkle(g,343,143,6,'#f8f5b2');
      sparkle(g,405,134,4,'#e1ffce');
      avatar(g,367,202,{size:1.55,time,run:!mutedMotion.matches,smile:true,character:quest.character});
      spiritArt(g, SPIRITS[0], 317, 154, time);
      spiritArt(g, SPIRITS[1], 413, 126, time);
      spiritArt(g, SPIRITS[2], 445, 148, time);
      g.restore();
      return;
    }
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
    for (const peer of peers) drawPeer(g, peer, player, camera, time);
    const bossX=player+180;
    SPIRITS.filter(spirit => quest.savedSpirits.has(spirit.id)).forEach((companion, index) => {
      const x = won ? bossX - 75 + index * 75 : player - 34 - index * 17;
      const y = won ? 117 - (index % 2) * 22 : quest.y / 2 - 29 + (index % 2) * 12;
      spiritArt(g, companion, x, y, time + index * .7);
    });
    if (quest.shields > 0 && !won) bubbleRing(g, player, quest.y / 2 - 23, 26, '#b3fff280');
    if(quest.invincible<=0||Math.floor(time*12)%2===0){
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
