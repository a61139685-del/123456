export const STAGES = [
  {
    name: '新手草原', label: '笑容的起點',
    hint: '看見坑洞就張嘴起跳。',
    speed: 234, demoSpeed: 222,
    route: [
      [1030, 95, 0], [850, 120, 0], [840, 142, 0], [920, 157, 0, 'flag'],
      [845, 171, 0], [950, 188, 0], [1000, 140, 0], [925, 203, 0, 'flag'],
      [890, 221, 0], [850, 177, 0], [870, 230, 0], [950, 0, 0],
    ],
    demo: [
      [820, 95, 0], [630, 144, 0], [780, 190, 0, 'flag'], [650, 0, 0],
    ],
  },
  {
    name: '枯萎森林', label: '用星光照亮森林',
    hint: '看見紫色藤蔓就微笑，星光能清除藤蔓。',
    narrowHint: '踏上窄平台前先放鬆，慢速比較容易掌握落點。',
    speed: 250, demoSpeed: 236,
    route: [
      [1080, 138, 0, 'vine'], [380, 120, -22], [235, 132, 0], [1030, 171, 0, 'flag'],
      [690, 135, 0, 'vine-pair'], [270, 115, -31], [214, 151, 2], [1090, 195, 0, 'flag'],
      [650, 173, 0, 'vine'], [280, 135, -32], [215, 133, -18], [1070, 185, 0, 'flag'],
      [1020, 198, 0, 'vine-pair'], [370, 160, -25], [220, 127, 0], [1000, 0, 0],
    ],
    demo: [
      [850, 137, 0, 'vine'], [290, 115, -24], [260, 118, 0], [780, 0, 0, 'flag'],
    ],
  },
  {
    name: '撲克臉城堡', label: '最後的對決',
    hint: '城堡就在前方，準備迎戰撲克臉大魔王。',
    speed: 249, demoSpeed: 233,
    route: [
      [1060, 129, 0, 'vine'], [470, 169, -18], [410, 162, 0], [980, 181, 0, 'flag'],
      [650, 149, 0, 'vine-pair'], [305, 127, -29], [365, 189, 0], [1240, 0, 0],
    ],
    demo: [
      [800, 124, 0, 'vine'], [390, 112, -20], [1020, 0, 0, 'flag'],
    ],
  },
];

export const ACTIONS = {
  neutral: { face: '正常臉', keys: '放開所有按鍵', glyph: '○' },
  tilt: { face: '歪頭', keys: 'Shift', glyph: '»' },
  jump: { face: '張嘴', keys: 'Space', glyph: '↑' },
  smile: { face: '微笑', keys: 'X', glyph: '✦' },
};

export const SPIRITS = [
  { id: 'sprout', name: '芽芽', action: 'jump', hint: '靠近泡泡時張嘴跳起', now: '現在跳起！', tint: '#a8f5c6' },
  { id: 'ember', name: '火花', action: 'smile', hint: '微笑，用星光打破泡泡', now: '發射星光！', tint: '#ffc0df' },
  { id: 'tumble', name: '歪歪', action: 'tilt', hint: '歪頭加速穿過泡泡', now: '保持加速！', tint: '#ffdb8d' },
];

export const BOSS_ROUNDS = [
  { sequence: ['neutral'], seconds: 3 },
  { sequence: ['tilt'], seconds: 3 },
  { sequence: ['jump'], seconds: 2 },
  { sequence: ['smile', 'jump'], seconds: 2 },
  { sequence: ['smile'], seconds: 8, hold: 3 },
];

export const STANDARD_BOSS_ROUNDS = [
  { sequence: ['neutral'], seconds: 2.6 },
  { sequence: ['tilt', 'jump'], seconds: 2.9 },
  { sequence: ['smile'], seconds: 1.7 },
  { sequence: ['jump', 'smile', 'tilt'], seconds: 3.3 },
  { sequence: ['smile'], seconds: 6.5, hold: 3 },
];

function buildUpperRoute(level, platforms) {
  const ground = platforms[[2, 3, 0][level]];
  const first = {
    x: ground.x + 238, end: ground.x + 426, y: ground.y - 122,
    kind: level === 1 ? 'crumble' : 'upper',
  };
  const balcony = {
    x: ground.x + 451, end: ground.x + 610,
    y: ground.y - (level === 2 ? 207 : 149), kind: 'upper',
  };
  const springs = [{ x: ground.x + 126, radius: 61, power: 730, floor: ground }];
  if (level === 2) springs.push({ x: ground.x + 355, radius: 68, power: 655, floor: first });
  return {
    first, balcony, springs, jumpAt: ground.x + 360,
    chest: { x: ground.x + 575, y: balcony.y - 25, reward: [8, 10, 12][level] },
  };
}

export function buildStage(index, demo) {
  const info = STAGES[index];
  let position = 0;
  const platforms = [], gems = [], vines = [], flags = [];
  const route = demo ? info.demo : info.route;
  route.forEach(([width, gap, elevation, item], number) => {
    const x = position;
    const y = 418 + elevation;
    platforms.push({ x, end: x + width, y, gap });
    const flag = item === 'flag' || number === 0;
    if (flag) flags.push({ x: x + (number === 0 ? 86 : 95), y, index: number });
    const vinePositions = item === 'vine-pair' ? [.43, .75] : item === 'vine' ? [.56] : [];
    for (const fraction of vinePositions) {
      vines.push({ x: x + Math.round(width * fraction), y, id: vines.length, paired: vinePositions.length > 1 });
    }
    const gemPositions = item === 'vine-pair' ? [.25, .93] : width > 500 ? [.29, .67] : [.5];
    for (const fraction of gemPositions) {
      const gemX = x + Math.round(width * fraction);
      if (vines.some(vine => Math.abs(vine.x - gemX) < 98)) continue;
      gems.push({ x: gemX, y: y - 33, id: gems.length });
    }
    if (gap) {
      const count = gap > 155 ? 4 : 3;
      for (let coin = 0; coin < count; coin++) {
        const factor = coin / (count - 1);
        gems.push({
          x: x + width - 43 + (gap + 69) * factor,
          y: y - 42 - Math.sin(Math.PI * factor) * 57,
          id: gems.length,
        });
      }
    }
    position += width + gap;
  });
  const ground = index === 2 ? platforms.at(-1) : platforms[0];
  const spirit = {
    ...SPIRITS[index],
    x: [ground.end - 235, ground.end - 160, ground.x + 365][index],
    ground: ground.y,
    y: ground.y - (index === 0 ? 93 : 58),
  };
  const upper = buildUpperRoute(index, platforms);
  for (const floor of [upper.first, upper.balcony]) {
    for (const distance of [28, 64]) {
      gems.push({ x: floor.x + distance, y: floor.y - 33, id: gems.length });
    }
  }
  return {
    info, platforms, gems, vines, flags, spirit, upper,
    // Check higher surfaces first when a descending player crosses two surfaces in a frame.
    floors: [upper.balcony, upper.first, ...platforms],
    speed: demo ? info.demoSpeed : info.speed,
    exit: position - (index === 2 ? 350 : index === 1 && demo ? 80 : 235),
  };
}
