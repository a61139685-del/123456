export const CHARACTERS = [
  {
    id: 'fox', name: '狐狸', trait: '星光冷卻更短', cooldown: .95,
    colors: { main: '#ed9261', light: '#ffe4b7', scarf: '#a8f4d8' },
  },
  {
    id: 'monkey', name: '猴子', trait: '一般跳躍更高', jump: 1.08,
    colors: { main: '#b27461', light: '#ffd5ad', scarf: '#f9bbdf' },
  },
  {
    id: 'cheetah', name: '獵豹', trait: '跑步速度更快', speed: 1.06,
    colors: { main: '#efba58', light: '#fff0b8', scarf: '#b8ddff' },
  },
  {
    id: 'bear', name: '小熊', trait: '多一顆愛心', extraHearts: 1,
    colors: { main: '#ae8092', light: '#f3c8b4', scarf: '#d8c1fa' },
  },
];

export function getCharacter(id) {
  return CHARACTERS.find(character => character.id === id) ?? CHARACTERS[0];
}
