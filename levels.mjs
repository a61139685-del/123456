export const STAGES = [
  {
    name: '新手草原', label: '笑容的起點',
    hint: ['看見坑洞就張嘴起跳。', '長坑洞前可以歪頭加速，再張嘴起跳。'],
    speed: 222,
    route: [
      [1030, 95, 0], [850, 114, 0], [840, 135, 0], [920, 151, 0, 'flag'],
      [845, 165, 0], [950, 180, 0], [1000, 130, 0], [925, 185, 0, 'flag'],
      [890, 203, 0], [850, 169, 0], [870, 208, 0], [950, 0, 0],
    ],
    demo: [
      [820, 95, 0], [630, 144, 0], [780, 190, 0, 'flag'], [650, 0, 0],
    ],
  },
  {
    name: '枯萎森林', label: '用星光照亮森林',
    hint: ['看見紫色藤蔓就微笑，星光能清除藤蔓。', '踏上窄平台前先放鬆，慢速比較容易掌握落點。'],
    speed: 236,
    route: [
      [1080, 135, 0, 'vine'], [420, 118, -22], [270, 125, 0], [1030, 163, 0, 'flag'],
      [690, 125, 0, 'vine'], [300, 111, -31], [245, 144, 2], [1090, 180, 0, 'flag'],
      [650, 160, 0, 'vine'], [315, 128, -32], [245, 123, -18], [1070, 177, 0, 'flag'],
      [1020, 182, 0, 'vine'], [400, 155, -25], [250, 118, 0], [1000, 0, 0],
    ],
    demo: [
      [850, 137, 0, 'vine'], [290, 115, -24], [260, 118, 0], [780, 0, 0, 'flag'],
    ],
  },
  {
    name: '撲克臉城堡', label: '最後的對決',
    hint: ['城堡就在前方，準備迎戰撲克臉大魔王。', '看魔王舉的牌，在倒數結束前做出指定表情。'],
    speed: 233,
    route: [
      [1060, 122, 0, 'vine'], [510, 158, -18], [470, 155, 0], [980, 165, 0, 'flag'],
      [650, 134, 0, 'vine'], [350, 115, -29], [430, 166, 0], [1240, 0, 0],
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
    if (item === 'vine') vines.push({ x: x + Math.round(width * .56), y, id: number });
    for (const fraction of width > 500 ? [.29, .67] : [.5]) {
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
  return { info, platforms, gems, vines, flags, spirit, exit: position - (index === 2 ? 350 : 235) };
}
