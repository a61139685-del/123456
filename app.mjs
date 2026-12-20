import { ACTIONS, SPIRITS, STAGES } from './levels.mjs?v=8';
import { BOSS_ULTIMATE, COMBO_SECONDS, Quest, ULTIMATE_ENERGY } from './game.mjs?v=15';
import { Scene, drawCharacterIcon, drawPortraitPreview, stagePreview } from './scene.mjs?v=16';
import { CHARACTERS, getCharacter } from './characters.mjs?v=7';
import { CALIBRATION, FaceCamera, makePortrait } from './camera.mjs?v=16';
import { Sound } from './audio.mjs?v=15';
import { OnlineRoom, randomCode } from './multiplayer.mjs?v=7';
import { Leaderboard, RANK_ID, RANK_NAME } from './leaderboard.mjs?v=10';

const byId = id => document.getElementById(id);
const overlay = byId('screen-overlay');
const dialog = byId('dialog');
const hint = byId('game-hint');
const runWidgets = byId('run-widgets');
const rescueCue = byId('rescue-cue');
const comboHUD = byId('combo-hud');
const cameraView = byId('camera-view');
const cameraPanel = cameraView.parentElement;
const cameraPanelNext = cameraView.nextElementSibling;
const camera = new FaceCamera(byId('camera-video'));
const scene = new Scene(byId('game'));
const sound = new Sound();
const multiplayer = new OnlineRoom();
const leaderboard = new Leaderboard(multiplayer.endpoint);
const pressed = new Set();
const tapped = new Set();
const touches = new Map();
const inputRows = [...document.querySelectorAll('[data-input]')];
for (const row of inputRows) row.insertAdjacentHTML('beforeend','<span hidden class="expression-meter" aria-hidden="true"><i></i></span>');
const levelCards = [...document.querySelectorAll('[data-level]')];
levelCards.forEach((card,index) => stagePreview(card.querySelector('canvas'),index));
const coarsePointer = matchMedia('(any-pointer: coarse)');
const touchCapable = () => navigator.maxTouchPoints > 0 || coarsePointer.matches;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const demoFromURL = new URLSearchParams(location.search).get('demo') === '1';
const SCORE_KEY = 'face-quest-scores-v1';
const SHORT_ROUTE_SCORE_KEY = 'face-quest-short-route-scores-v1';
const CHARACTER_KEY = 'face-quest-character-v1';
const STORY = [
  { title: '表情消失的那天', text: '在表情王國，居民都用表情說話。' },
  { title: '撲克臉大魔王', text: '魔王用撲克牌封住了王國的表情，街上從此一片安靜。' },
  { title: '最後的表情精靈' },
];
const GESTURE_GUIDANCE = {
  neutral: '先放鬆臉部，記錄你的正常臉。接著做一個大招表情，例如噘嘴或抬眉。',
  'recording-neutral': '看向鏡頭，保持正常臉。',
  pose: '選一個容易重複的表情，例如噘嘴或抬眉，對著框線做並保持一下。',
  'recording-pose': '保持你的大招表情，直到讀取完成。',
  different: '這個表情和正常臉太像。換個動作，或把表情做得明顯一點。',
  conflict: '這個表情太像平常的張嘴或微笑。試試看噘嘴、抬眉，或加上另一個明顯的動作。',
  ready: '已記住你的表情。能量滿時，先放鬆一下，再做這個表情並保持約一秒。',
};
const compareScores = (a, b) => a.seconds - b.seconds || b.gems - a.gems;
const STAGE_MUSIC = ['meadow', 'forest', 'castle'];
const timeText = time => {
  const seconds = Math.floor(time);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
};
const methodText = { camera: '鏡頭', keyboard: '鍵盤', touch: '觸控', mixed: '混合' };
const NETWORK_STATES = {
  countdown: 'countdown', run: 'run', paused: 'pause', between: 'between',
  boss: 'boss', victory: 'finish', failed: 'retry',
};
const PLAYER_STATUS = {
  countdown: '準備起跑', pause: '暫停中', between: '關卡完成', boss: '挑戰魔王',
  finish: '已通關', retry: '準備再試',
};

let demo = demoFromURL;
let front = 'home';
let method = 'keyboard';
let introIndex = 0;
let cameraError = '';
let photoNote = '';
let portraitDraft = null;
let portraitRotation = 0;
let portraitFine = false;
function refreshPortrait() {
  portraitDraft.texture = makePortrait(portraitDraft, portraitRotation, portraitFine);
  drawPortraitPreview(byId('photo-preview'), character, portraitDraft.texture);
  for(const option of overlay.querySelectorAll('[data-detail]')) {
    option.setAttribute('aria-pressed', String((option.dataset.detail==='fine')===portraitFine));
  }
}
let scoreTab = demo ? 'demo' : 'standard';
let scoreScope = leaderboard.endpoint ? 'public' : 'local';
let scoreRequest = 0;
let resultSaved = false;
let bestMessage = '';
function preciseTime(seconds) {
  const hundredths=Math.round(seconds*100);
  return timeText(hundredths/100)+'.'+String(hundredths%100).padStart(2,'0');
}
let overlayKey = '';
let savedFocus = null;
let previousTime = performance.now();
let hudKey = '';
let bossKey = '';
let ultimateKey = '';
let rescueKey = '';
let cueKey = '';
let comboKey = '';
let onlineKey = '';
let finishUntil = 0;
let character = getCharacter();
try { character = getCharacter(localStorage.getItem(CHARACTER_KEY)); } catch {}

const quest = new Quest((kind, data) => {
  if (kind === 'victory') {
    finishUntil = performance.now() + 12000;
    addScore();
    camera.stop();
  }
  if (kind === 'state') {
    updateOverlay();
    updateMusic();
  } else {
    sound.play(kind, data);
  }
});
quest.init(demo, method, character.id);

const characterPicker = byId('character-picker');
const characterOptions = byId('character-options');
const characterButtons = CHARACTERS.map(option => {
  const choice = document.createElement('button');
  choice.type = 'button';
  choice.className = 'character-card';
  choice.setAttribute('role', 'radio');
  choice.style.setProperty('--skin', option.colors.scarf);
  const portrait = document.createElement('canvas');
  portrait.width = 82;
  portrait.height = 68;
  portrait.setAttribute('aria-hidden', 'true');
  drawCharacterIcon(portrait, option);
  const details = document.createElement('span');
  const name = document.createElement('strong');
  const trait = document.createElement('small');
  name.textContent = option.name;
  trait.textContent = option.trait;
  details.append(name, trait);
  choice.append(portrait, details);
  choice.addEventListener('click', () => chooseCharacter(option));
  return choice;
});
characterOptions.replaceChildren(...characterButtons);

function updateCharacterPicker() {
  characterButtons.forEach((choice, index) => {
    const selected = CHARACTERS[index] === character;
    choice.setAttribute('aria-checked', String(selected));
    choice.tabIndex = selected ? 0 : -1;
  });
}

function chooseCharacter(option) {
  if (option !== character) {
    sound.unlock();
    sound.play('select');
    if (!reducedMotion.matches) byId('game').animate([{filter:'brightness(1.12)'},{filter:'none'}],{duration:220});
  }
  character = option;
  quest.init(demo, method, character.id);
  try { localStorage.setItem(CHARACTER_KEY, character.id); } catch {}
  updateCharacterPicker();
}

characterOptions.addEventListener('keydown', event => {
  const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
  if (!step) return;
  event.preventDefault();
  const next = (CHARACTERS.indexOf(character) + step + CHARACTERS.length) % CHARACTERS.length;
  chooseCharacter(CHARACTERS[next]);
  characterButtons[next].focus();
});
updateCharacterPicker();

function scores(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key) || '[]');
    if (!Array.isArray(data)) return [];
    return data.filter(entry => entry && Number.isFinite(entry.seconds) && Number.isFinite(entry.gems) &&
      Number.isFinite(entry.retries) && typeof entry.demo === 'boolean' && Object.hasOwn(methodText, entry.method));
  } catch {
    return [];
  }
}

function addScore() {
  if (resultSaved) return;
  resultSaved = true;
  const key = quest.demo ? SCORE_KEY : SHORT_ROUTE_SCORE_KEY;
  const existing = scores(key);
  const entries = existing.filter(entry => entry.demo === quest.demo);
  const entry = {
    seconds: Math.round(quest.elapsed * 100) / 100,
    gems: quest.gems, method: quest.method, retries: quest.retries, demo: quest.demo,
    rescued: quest.savedSpirits.size, combo: quest.bestCombo, character: quest.character.id,
  };
  const previous = entries.slice().sort(compareScores)[0];
  bestMessage = !previous ? '第一次通關！' : entry.seconds < previous.seconds
    ? `刷新個人紀錄 · 快了 ${(previous.seconds-entry.seconds).toFixed(2)} 秒`
    : `個人最佳 ${preciseTime(previous.seconds)}`;
  entries.push(entry);
  const legacy = quest.demo ? existing.filter(entry => !entry.demo) : [];
  const limited = [...legacy, ...entries.sort(compareScores).slice(0, 5)];
  try { localStorage.setItem(key, JSON.stringify(limited)); } catch {}
  leaderboard.submit(entry);
}

function button(label, action, className = 'primary') {
  return `<button type="button" data-action="${action}" class="action ${className}">${label}</button>`;
}

function card(tag, title, body, actions = '', extra = '') {
  return `<section class="overlay-card"><div class="label">${tag}</div><h2>${title}</h2><p>${body}</p>${extra}${actions ? `<div class="dialog-actions">${actions}</div>` : ''}</section>`;
}

function updateOverlay(force = false) {
  const detail = { intro: introIndex, calibration: camera.expressions.step, gesture: camera.gesture.state };
  const key = front ? `${front}/${detail[front] ?? ''}`
    : `${quest.state}/${quest.state === 'between' ? quest.index : ''}`;
  if (!force && key === overlayKey) return;
  const focusInOverlay = overlay.contains(document.activeElement);
  overlayKey = key;
  characterPicker.hidden = front !== 'home';
  document.body.dataset.view = front || 'play';
  document.body.dataset.state = quest.state;
  if (front==='home' || front==='intro' || quest.state==='countdown') window.scrollTo(0,0);
  overlay.className = 'screen-overlay';
  if (overlay.contains(cameraView)) cameraPanel.insertBefore(cameraView, cameraPanelNext);
  overlay.replaceChildren();

  if (front === 'home') {
    overlay.classList.add('home');
    overlay.append(byId('home-template').content.cloneNode(true));
    if (touchCapable()) {
      const touchStart=overlay.querySelector('[data-action="keyboard"]');
      touchStart.querySelector('span').textContent='觸控開始';
      touchStart.querySelector('svg').innerHTML='<path d="M8 9V6a4 4 0 0 1 8 0v2M11 15V6a1.5 1.5 0 0 1 3 0v6l3-1 4 3v4l-3 4h-7l-6-7q0-3 3-1l3 2"/>';
    }
    const toggle = overlay.querySelector('[data-action="demo"]');
    toggle.setAttribute('aria-pressed', String(demo));
    toggle.innerHTML = '<i aria-hidden="true"></i>快速展示模式';
  } else if (front || !['run', 'boss'].includes(quest.state)) {
    overlay.classList.add('center');
    if (front === 'intro') {
      const chapter = STORY[introIndex];
      const finalPage = introIndex === STORY.length - 1;
      const nextLabel = finalPage ? (method === 'camera' ? '開始校準' : '開始遊戲') : '下一步';
      const skip = finalPage ? '' : button('略過故事', 'skip-intro', 'secondary');
      overlay.innerHTML = card(`故事序章 · ${introIndex + 1} / ${STORY.length}`, chapter.title,
        chapter.text ?? `${character.name}還能做表情。和牠一起找回大家的笑容。`,
        button(nextLabel, 'next-intro') + skip,
        '<div class="story-steps">'+STORY.map((_,i)=>'<i class="'+(i===introIndex?'current':'')+'"></i>').join('')+'</div>');
      overlay.querySelector('.overlay-card').insertAdjacentHTML('beforeend','<button class="text-button" data-action="home">返回選角</button>');
    } else if (front === 'loading') {
      overlay.innerHTML = card('鏡頭設定', '正在啟動鏡頭', '請在瀏覽器允許使用鏡頭。遊戲只在你的裝置上分析畫面。',
        button('改用鍵盤', 'fallback', 'secondary'));
    } else if (front === 'camera-error') {
      overlay.innerHTML = card('鏡頭設定', '需要調整鏡頭', '<span id="camera-error-text"></span>',
        button('重試鏡頭', 'retry-camera') + button('鍵盤開始', 'fallback', 'secondary'));
      byId('camera-error-text').textContent = cameraError;
    } else if (front === 'calibration') {
      const step = CALIBRATION[camera.expressions.step];
      const steps = CALIBRATION.map(({ label }, index) =>
        `<span class="step${index === camera.expressions.step ? ' now' : index < camera.expressions.step ? ' done' : ''}">${index < camera.expressions.step ? '✓ ' : ''}${label}</span>`).join('');
      overlay.innerHTML = card('表情校準', step.label, step.text,
        button('改用鍵盤', 'fallback', 'secondary'),
        `<div class="steps">${steps}</div><div class="cal-progress" aria-hidden="true"><i id="cal-fill"></i></div>`);
    } else if (front === 'gesture') {
      const state = camera.gesture.state;
      const gestureAction = {
        neutral: button('記錄正常臉', 'record-gesture'),
        pose: button('記錄大招表情', 'record-gesture'),
        different: button('再錄一次', 'record-gesture'),
        conflict: button('再錄一次', 'record-gesture'),
        ready: button('下一步', 'portrait') + button('重錄', 'reset-gesture', 'secondary'),
      };
      const recording = state.startsWith('recording-');
      const skip = state === 'ready' ? '' : button('用 Z 或按鈕施放', 'skip-gesture', 'secondary');
      overlay.innerHTML = card('鏡頭設定', '自訂大招表情', GESTURE_GUIDANCE[state],
        (gestureAction[state] ?? '') + skip,
        recording ? '<progress id="gesture-meter" aria-label="表情記錄進度" max="1" value="0"></progress>' : '');
    } else if (front === 'portrait') {
      overlay.innerHTML = card('校準完成', `把你的臉借給${character.name}`, '拍照後可以預覽完整造型。照片只留在這一次遊戲。<span id="photo-note"></span>',
        button('拍照', 'capture') + button('使用動物原本的臉', 'play', 'secondary'));
      byId('photo-note').textContent = photoNote;
    } else if (front === 'photo-review') {
      overlay.innerHTML = card('造型預覽', `你的${character.name}造型`, '用表情做成像素臉，或保留照片的五官。',
        button('使用這張開始', 'accept-photo') + button('重拍', 'retake-photo', 'secondary'),
        `<div class="portrait-review">
          <canvas id="photo-preview" width="304" height="256" role="img" aria-label="套用照片後的${character.name}造型"></canvas>
          <div class="portrait-controls" role="group" aria-label="臉部細節">
            <button type="button" data-action="detail" data-detail="pixel">像素臉</button>
            <button type="button" data-action="detail" data-detail="fine">照片臉</button>
          </div>
          <div class="portrait-controls">
            <button type="button" data-action="rotate-photo-left">↶ 向左微調</button>
            <button type="button" data-action="rotate-photo-right">↷ 向右微調</button>
          </div>
        </div>`);
      refreshPortrait();
    } else if (quest.state === 'countdown') {
      overlay.innerHTML = '<div id="ready-count" class="ready-count" aria-label="起跑倒數">3</div>';
    } else if (quest.state === 'between') {
      const next = STAGES[quest.index+1];
      overlay.innerHTML = card('關卡完成', next.name, `${next.label}。<br>${next.hint}`, button('前往下一關 →', 'next'));
    } else if (quest.state === 'paused') {
      const details = quest.pauseReason === 'camera'
        ? '鏡頭暫時看不到你的臉。請回到畫面中央，或切換鍵盤繼續。'
        : '準備好後就繼續冒險。';
      overlay.innerHTML = card('遊戲暫停', '休息一下', details,
        button('繼續遊戲', 'resume') + (method === 'camera' ? button('切換鍵盤', 'switch-input', 'secondary') : '') +
        button('回到首頁', 'home', 'secondary'));
    } else if (quest.state === 'failed') {
      overlay.innerHTML = card('挑戰還沒結束', `${character.name}再試一次`, quest.boss ? '重新挑戰撲克臉大魔王。' : '從最近的旗幟起跑，補滿愛心。',
        button('再試一次', 'retry') + (method === 'camera' ? button('切換鍵盤', 'switch-input', 'secondary') : '') +
        button('回到首頁', 'home', 'secondary'));
    } else if (quest.state === 'victory') {
      const fullRescue = quest.savedSpirits.size === SPIRITS.length;
      const ending = quest.boss?.starBurst ? `星光大招擊破魔王，收下了 ${BOSS_ULTIMATE.stars} 顆星光幣！`
        : fullRescue ? '三隻精靈用自己的表情，教魔王重新笑了起來。' : '原來魔王只是忘了怎麼笑。你把表情還給了大家。';
      overlay.innerHTML = card(fullRescue ? '全員救出' : '冒險完成', '王國又笑了！', ending,
        button('再玩一次', 'home') + button('查看排行', 'scores', 'secondary'),
        `<div class="best-time">${bestMessage}</div><div class="result-stats"><span>時間 ${preciseTime(quest.elapsed)}</span><span>星光 ${quest.gems}</span><span>續關 ${quest.retries}</span><span>精靈 ${quest.savedSpirits.size} / ${SPIRITS.length}</span><span>寶箱 ${quest.skyChests.size} / ${STAGES.length}</span><span>最高 ${quest.bestCombo} 連擊</span></div>`);
    }
  }
  if (['calibration', 'gesture', 'portrait'].includes(front)) {
    overlay.classList.add('camera-setup');
    const preview = document.createElement('div');
    preview.className = 'setup-preview';
    const instruction = document.createElement('p');
    instruction.textContent = '把整張臉放在框線中央';
    preview.append(cameraView, instruction);
    overlay.querySelector('.overlay-card > p').after(preview);
  }
  if (focusInOverlay || front === 'intro' || ['between', 'paused', 'failed', 'victory'].includes(quest.state)) {
    overlay.querySelector('button')?.focus({ preventScroll: true });
  }
}

function home() {
  camera.stop();
  scene.photo = null;
  portraitDraft = null;
  front = 'home';
  method = 'keyboard';
  quest.init(demo, method, character.id);
  quest.state = 'home';
  resultSaved = false;
  photoNote = '';
  clearInput();
  updateOverlay();
}

function selectInput(selection) {
  sound.unlock();
  method = selection;
  front = 'intro';
  quest.init(demo, selection === 'keyboard' && touchCapable() ? 'touch' : selection, character.id);
  quest.state = 'home';
  introIndex = 0;
  updateOverlay();
}

function startGame() {
  portraitDraft = null;
  front = null;
  clearInput();
  quest.start();
}

async function startCamera() {
  front = 'loading';
  updateOverlay();
  try {
    const ready = await camera.start();
    if (!ready || front !== 'loading') return;
    front = 'calibration';
    updateOverlay();
  } catch (error) {
    if (front !== 'loading') return;
    cameraError = error.message;
    front = 'camera-error';
    updateOverlay();
  }
}

function finishIntro() {
  if (method === 'camera') startCamera();
  else startGame();
}

function switchInput() {
  camera.stop();
  method = 'keyboard';
  clearInput();
  if (front) {
    quest.method = touchCapable() ? 'touch' : 'keyboard';
    startGame();
    return;
  }
  quest.method = 'mixed';
  if (quest.state === 'paused') quest.resume();
  if (quest.state === 'failed') quest.retry();
}

function tryResume() {
  if (method === 'camera' && !camera.isReady(performance.now())) return;
  clearInput();
  quest.resume();
}

function playAction(action, detail) {
  sound.unlock();
  switch (action) {
    case 'camera': selectInput('camera'); break;
    case 'keyboard': selectInput('keyboard'); break;
    case 'demo': demo = !demo; updateOverlay(true); break;
    case 'next-intro':
      if (introIndex === STORY.length - 1) finishIntro();
      else {
        introIndex++;
        updateOverlay();
      }
      break;
    case 'skip-intro': finishIntro(); break;
    case 'fallback':
    case 'switch-input': switchInput(); break;
    case 'retry-camera': startCamera(); break;
    case 'record-gesture':
      camera.gesture.record();
      updateOverlay();
      break;
    case 'reset-gesture':
      camera.gesture.reset();
      updateOverlay();
      break;
    case 'skip-gesture':
      camera.gesture.reset();
      front = 'portrait';
      updateOverlay();
      break;
    case 'portrait':
      front = 'portrait';
      updateOverlay();
      break;
    case 'capture': {
      portraitDraft = camera.capture();
      if (portraitDraft) {
        portraitRotation = 0;
        photoNote = '';
        front = 'photo-review';
        updateOverlay();
      } else {
        photoNote = ' 請把整張臉移到框線中央，再拍一次。';
        updateOverlay(true);
      }
      break;
    }
    case 'detail':
      portraitFine = detail==='fine';
      refreshPortrait();
      break;
    case 'rotate-photo-left':
    case 'rotate-photo-right':
      portraitRotation += action === 'rotate-photo-left' ? -2 : 2;
      refreshPortrait();
      break;
    case 'retake-photo':
      portraitDraft = null;
      front = 'portrait';
      updateOverlay();
      break;
    case 'accept-photo':
      scene.photo = portraitDraft.texture;
      startGame();
      break;
    case 'play': startGame(); break;
    case 'next': clearInput(); quest.nextLevel(); break;
    case 'resume': tryResume(); break;
    case 'retry':
      if (method === 'camera' && !camera.isReady(performance.now())) return;
      clearInput();
      quest.retry();
      break;
    case 'home': home(); break;
    case 'scores': showDialog('scores'); break;
  }
}

overlay.addEventListener('click', event => {
  const control = event.target.closest('[data-action]');
  if (control) playAction(control.dataset.action, control.dataset.detail);
});

function showDialog(kind) {
  savedFocus = document.activeElement;
  if (['run', 'boss', 'countdown'].includes(quest.state)) quest.pause();
  let content;
  if (kind === 'scores') {
    scoreTab = demo ? 'demo' : 'standard';
    scoreScope = leaderboard.endpoint ? 'public' : 'local';
    content = '<div id="scores-content"></div>';
  } else {
    content = `<div class="dialog-body">
      <p>先選動物造型，再選鏡頭或鍵盤開始。角色會自動往右跑，手機也可以用觸控按鈕。</p>
      <ul><li>歪頭或按住 <kbd>Shift</kbd> 加速，頭回正就恢復一般速度。</li>
      <li>張嘴或按 <kbd>Space</kbd> 跳躍。落地後先閉嘴，再做下一次跳躍。</li>
      <li>微笑或按 <kbd>X</kbd> 發射星光清除紫色藤蔓。</li>
      <li>累積 28 點星光可放一次大招。做出設定的表情、按 <kbd>Z</kbd> 或按大招按鈕就能施放。在跑道會清除障礙，在魔王戰會直接擊破魔王並收集 ${BOSS_ULTIMATE.stars} 顆星光幣。</li>
      <li>Boss 前補滿生命。依亮起的提示做表情，最後維持微笑或按住 <kbd>X</kbd> 三秒。</li></ul>
      <p>路上每關有一隻泡泡精靈。跳起救芽芽，發射星光救火花，加速穿過泡泡救歪歪。每救一隻，就有一個泡泡護盾替你擋一次傷害。</p>
      <p>趁連擊條用完前接著撿星光。5 連擊起，每顆值 2 點。10 連擊起，每顆值 3 點。</p>
      <p>踩到紫色彈簧時跳躍，就能登上二樓。跟著箭頭再跳一次拿寶箱。森林的跳台會碎掉，城堡的金色彈簧能把你彈上高塔。</p>
      <p>平台邊緣的箭頭是起跳點。金色雙箭頭代表長坑洞，先加速再起跳，直到落地。第一次玩可以從快速展示模式開始。</p>
      <p>鏡頭模式下，每個動作旁的短條會顯示離觸發門檻還有多遠。大招充滿後先放鬆，再做自訂表情，保持到圓環填滿。</p>
      <p>用 <kbd>Esc</kbd> 暫停。右上方的 <kbd>BGM</kbd> 可以單獨開關背景音樂。</p>
      <p>網頁版會顯示同房玩家。要在場景裡看到彼此，請選相同路線並跑到同一關。也可以建立朋友房，把房間連結分享給同學。角色會以匿名編號顯示。</p>
      <p>公開網頁版會用匿名編號把新通關成績登上公開排行。鏡頭畫面與頭像在裝置上處理。</p>
    </div>`;
  }
  dialog.innerHTML = `<div class="dialog-head"><h2 id="dialog-title">${kind === 'scores' ? '通關排行' : '遊玩說明'}</h2><button type="button" class="dialog-close" data-dialog-close aria-label="關閉">✕</button></div>${content}`;
  if (kind === 'scores') updateScores();
  dialog.showModal();
}

function localScoreGroups() {
  const original = scores(SCORE_KEY);
  const previousRuns = original.filter(entry => !entry.demo);
  const groups = [
    { id: 'standard', title: '正式路線', entries: scores(SHORT_ROUTE_SCORE_KEY) },
    { id: 'demo', title: '快速展示', entries: original.filter(entry => entry.demo) },
  ];
  if (previousRuns.length) groups.push({ id: 'legacy', title: '舊版路線', entries: previousRuns });
  return groups;
}

function renderScores(result, entries, isPublic) {
  if (isPublic) {
    const rows = entries.filter(entry => entry && typeof entry.id === 'string' && RANK_ID.test(entry.id) &&
      Number.isSafeInteger(entry.centiseconds) && Number.isSafeInteger(entry.gems) &&
      Object.hasOwn(methodText, entry.method)).map((entry, index) => {
        const yours = entry.id === leaderboard.you;
        const time = preciseTime(entry.centiseconds/100);
        const name = typeof entry.nickname === 'string' && RANK_NAME.test(entry.nickname) && entry.nickname
          ? entry.nickname : `玩家 ${entry.id.toUpperCase()}`;
        return `<tr><td>${index + 1}</td><td>${name}${yours ? ' <b>你</b>' : ''}<small>${getCharacter(entry.character).name} · ${methodText[entry.method]}</small></td><td>${time}</td><td>${entry.gems}</td></tr>`;
      }).join('');
    result.innerHTML = rows
      ? `<table class="score-table public-scores"><thead><tr><th scope="col">排名</th><th scope="col">玩家</th><th scope="col">時間</th><th scope="col">星光</th></tr></thead><tbody>${rows}</tbody></table>`
      : '<p class="score-note">這條路線還沒有公開成績。打敗魔王後會自動登記。</p>';
    return;
  }
  const rows = entries.map((entry, index) =>
    `<tr><td>${index + 1}</td><td>${preciseTime(entry.seconds)}</td><td>${entry.gems}</td><td>${Number.isInteger(entry.rescued) ? entry.rescued : '—'}</td><td>${methodText[entry.method]}</td><td>${entry.retries}</td></tr>`).join('');
  result.innerHTML = rows
    ? `<table class="score-table"><thead><tr><th>排名</th><th>時間</th><th>星光</th><th>精靈</th><th>操作</th><th>續關</th></tr></thead><tbody>${rows}</tbody></table>`
    : '<p class="score-note">這台裝置還沒有通關紀錄。</p>';
}

function updateScores() {
  const isPublic = scoreScope === 'public';
  const groups = localScoreGroups().filter(group => !isPublic || group.id !== 'legacy');
  const group = groups.find(item => item.id === scoreTab) ?? groups[0];
  scoreTab = group.id;
  const scope = leaderboard.endpoint
    ? `<div class="score-tabs" aria-label="成績來源">${[['public', '公開排行'], ['local', '本機紀錄']].map(([id, title]) =>
      `<button type="button" data-score-scope="${id}" aria-pressed="${scoreScope === id}">${title}</button>`).join('')}</div>`
    : '';
  const tabs = `<div class="score-tabs" aria-label="路線">${groups.map(item =>
    `<button type="button" data-score-tab="${item.id}" aria-pressed="${group.id === item.id}">${item.title}</button>`).join('')}</div>`;
  const note = isPublic ? '<p class="score-note">各路線取前 10 名，每個瀏覽器以最快成績參加。</p>' : '';
  const nicknameForm = isPublic ? `<form id="rank-name-form">
    <label for="rank-name">公開暱稱</label>
    <div><input id="rank-name" name="nickname" maxlength="24" autocomplete="off" placeholder="輸入遊戲暱稱"><button type="submit">儲存</button></div>
    <p id="rank-name-status" role="status">最多 12 字。留空可用玩家編號。</p>
  </form>` : '';
  byId('scores-content').innerHTML = scope + nicknameForm + tabs + note + '<div id="score-results" aria-live="polite"></div>';
  if (isPublic) {
    byId('rank-name').value = leaderboard.nickname;
    void refreshScores(group.id);
  }
  else renderScores(byId('score-results'), group.entries.sort(compareScores).slice(0, 5), false);
}

dialog.addEventListener('submit', async event => {
  const form = event.target;
  if (form.id !== 'rank-name-form') return;
  event.preventDefault();
  const input = form.elements.nickname;
  const name = input.value.trim().normalize('NFKC');
  const status = form.querySelector('[role="status"]');
  if (!RANK_NAME.test(name)) {
    status.textContent = '請用 12 字以內的文字、數字、空格、連字號或底線。';
    return;
  }
  const save = form.querySelector('button');
  save.disabled = true;
  try {
    await leaderboard.saveNickname(name);
    if (!form.isConnected) return;
    input.value = leaderboard.nickname;
    status.textContent = name ? '暱稱已儲存。' : '已改用玩家編號。';
    void refreshScores(scoreTab);
  } catch {
    status.textContent = '暱稱暫時無法儲存，請再試一次。';
  } finally {
    save.disabled = false;
  }
});

async function refreshScores(route) {
  const result = byId('score-results');
  const request = ++scoreRequest;
  result.textContent = '正在讀取公開排行…';
  try {
    await leaderboard.flush();
    const entries = await leaderboard.list(route);
    if (request === scoreRequest && result.isConnected) renderScores(result, entries, true);
  } catch {
    if (request === scoreRequest && result.isConnected) {
      result.innerHTML = '<p class="score-note">暫時無法讀取公開排行。</p><button type="button" class="action secondary" data-score-refresh>重新讀取</button>';
    }
  }
}

dialog.addEventListener('click', event => {
  if (event.target.closest('[data-dialog-close]')) dialog.close();
  const scope = event.target.closest('[data-score-scope]');
  const route = event.target.closest('[data-score-tab]');
  if (scope || route) {
    if (scope) scoreScope = scope.dataset.scoreScope;
    else scoreTab = route.dataset.scoreTab;
    updateScores();
    const selector = scope ? '[data-score-scope]' : '[data-score-tab]';
    dialog.querySelector(`${selector}[aria-pressed="true"]`)?.focus();
  }
  if (event.target.closest('[data-score-refresh]')) void refreshScores(scoreTab);
});
dialog.addEventListener('close', () => {
  scoreRequest++;
  if (savedFocus?.isConnected) savedFocus.focus({ preventScroll: true });
  savedFocus = null;
});
byId('help-button').addEventListener('click', () => showDialog('help'));
byId('scores-button').addEventListener('click', () => showDialog('scores'));
window.addEventListener('online', () => {
  if (dialog.open && scoreScope === 'public' && byId('score-results')) void refreshScores(scoreTab);
  else void leaderboard.flush();
});
byId('pause-button').addEventListener('click', () => quest.pause());
byId('audio-button').setAttribute('aria-pressed', String(sound.enabled));
byId('audio-button').addEventListener('click', event => {
  sound.toggle();
  event.currentTarget.setAttribute('aria-pressed', String(sound.enabled));
});
byId('music-button').setAttribute('aria-pressed', String(sound.musicEnabled));
byId('music-button').addEventListener('click', event => {
  sound.toggleMusic();
  event.currentTarget.setAttribute('aria-pressed', String(sound.musicEnabled));
  updateMusic();
});
const fullscreen = byId('fullscreen-button');
fullscreen.hidden = !document.fullscreenEnabled;
fullscreen.addEventListener('click', () => {
  const action = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  action.catch(() => {});
});

const keyboard = { ShiftLeft: 'tilt', ShiftRight: 'tilt', ArrowRight: 'tilt', Space: 'jump', ArrowUp: 'jump', KeyX: 'smile' };
function clearInput() {
  pressed.clear();
  tapped.clear();
  touches.clear();
  document.querySelectorAll('[data-touch]').forEach(button => button.setAttribute('aria-pressed', 'false'));
}

window.addEventListener('keydown', event => {
  if (dialog.open || front || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.code === 'Escape' && !event.repeat) {
    if (quest.state === 'paused') tryResume();
    else quest.pause();
    return;
  }
  if (event.code === 'KeyZ' && !event.repeat) quest.castUltimate();
  if (method === 'camera' || !keyboard[event.code] || !['run', 'boss', 'countdown'].includes(quest.state)) return;
  if (event.code === 'Space' && event.target.closest?.('button:focus-visible') && event.target !== ultimateButton) return;
  event.preventDefault();
  pressed.add(event.code);
  const action = keyboard[event.code];
  if (!event.repeat && (action !== 'tilt' || quest.state === 'boss')) tapped.add(action);
});
window.addEventListener('keyup', event => pressed.delete(event.code));
window.addEventListener('blur', () => {
  clearInput();
  if (!front) quest.pause();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && !front) quest.pause();
  if (document.hidden) multiplayer.leave();
  updateMusic();
});
window.addEventListener('pagehide', () => {
  multiplayer.leave();
  camera.stop();
  sound.updateMusic(null);
  if (!front) {
    quest.pause('camera');
    if (method === 'camera') {
      method = 'keyboard';
      quest.method = 'mixed';
    }
  }
});

for (const control of document.querySelectorAll('[data-touch]')) {
  control.setAttribute('aria-pressed', 'false');
  control.addEventListener('pointerdown', event => {
    if (method === 'camera' || !['run', 'boss', 'countdown'].includes(quest.state)) return;
    event.preventDefault();
    control.setPointerCapture(event.pointerId);
    const action = control.dataset.touch;
    touches.set(event.pointerId, action);
    if (action !== 'tilt' || quest.state === 'boss') tapped.add(action);
    if (quest.method === 'keyboard' && pressed.size === 0) quest.method = 'touch';
    control.setAttribute('aria-pressed', 'true');
  });
  const release = event => {
    touches.delete(event.pointerId);
    if (![...touches.values()].includes(control.dataset.touch)) control.setAttribute('aria-pressed', 'false');
  };
  control.addEventListener('pointerup', release);
  control.addEventListener('pointercancel', release);
  control.addEventListener('lostpointercapture', release);
}

function getInput(now) {
  if (method === 'camera') {
    return camera.isReady(now, 250) ? { ...camera.expressions.active, ultimate: camera.gesture.active }
      : { tilt: false, jump: false, smile: false, ultimate: false };
  }
  const result = { tilt: false, jump: false, smile: false };
  for (const code of pressed) result[keyboard[code]] = true;
  for (const action of touches.values()) result[action] = true;
  for (const action of tapped) result[action] = true;
  tapped.clear();
  return result;
}

function updateCameraSetup() {
  if (camera.error) {
    camera.stop();
    cameraError = '鏡頭辨識暫時中斷。可重新校準，或切換鍵盤。';
    front = 'camera-error';
    updateOverlay();
  } else if (front === 'calibration') {
    if (camera.expressions.step >= CALIBRATION.length) {
      front = 'gesture';
      updateOverlay();
      sound.play('clear');
      return;
    }
    const key = `calibration/${camera.expressions.step}`;
    if (overlayKey !== key) {
      updateOverlay();
      sound.play('gem');
    }
    const fill = byId('cal-fill');
    if (fill) fill.style.width = `${Math.min(100, camera.expressions.meter / .52 * 100)}%`;
  } else {
    updateOverlay();
    const meter = byId('gesture-meter');
    if (meter) meter.value = camera.gesture.progress;
  }
}

const ultimateHud = byId('ultimate-hud');
const ultimateMeter = byId('ultimate-meter');
const ultimateButton = byId('ultimate-button');
ultimateMeter.max = ULTIMATE_ENERGY;
ultimateButton.addEventListener('click', () => quest.castUltimate());

function updateUltimate() {
  const active = !front && ['run', 'countdown', 'paused', 'between', 'boss'].includes(quest.state);
  const used = quest.ultimateStage !== null;
  const energy = quest.ultimateEnergy;
  const ready = quest.canCastUltimate;
  const useGesture = method === 'camera' && camera.gesture.profile;
  const poseHold=byId('pose-hold');
  poseHold.hidden=!(useGesture && ready && camera.gesture.held>0);
  if (!poseHold.hidden) poseHold.style.setProperty('--angle', 360*camera.gesture.held/camera.gesture.profile.hold+'deg');
  const key = `${active}/${used}/${energy}/${ready}/${Boolean(useGesture)}/${camera.gesture.armed}`;
  if (key === ultimateKey) return;
  ultimateKey = key;
  ultimateHud.hidden = !active;
  ultimateHud.classList.toggle('ready', ready);
  ultimateButton.disabled = !ready;
  ultimateMeter.value = energy;
  const cue = useGesture && ready ? (camera.gesture.armed ? '保持自訂表情或按 Z' : '先放鬆再做表情，或按 Z') : '已充滿';
  byId('ultimate-state').textContent = used ? '本趟已使用'
    : energy === ULTIMATE_ENERGY ? cue
      : `${energy} / ${ULTIMATE_ENERGY} · 每趟限一次`;
}

function updateRescues(active) {
  const rescued = SPIRITS.map(spirit => quest.savedSpirits.has(spirit.id));
  const key = `${rescued}/${quest.shields}/${quest.skyChests.size}`;
  if (key !== rescueKey) {
    rescueKey = key;
    byId('rescue-total').textContent = `${quest.savedSpirits.size} / ${SPIRITS.length}`;
    byId('spirit-list').innerHTML = SPIRITS.map((spirit, index) => {
      const marker = rescued[index] ? '✓' : ACTIONS[spirit.action].glyph;
      const label = rescued[index] ? '已救出' : '等待救援';
      return `<span class="spirit-chip" data-found="${rescued[index]}" style="--spirit:${spirit.tint}" title="${spirit.name} · ${label}"><b aria-hidden="true">${marker}</b><span>${spirit.name}<span class="sr-only"> ${label}</span></span></span>`;
    }).join('');
    byId('shield-count').lastElementChild.textContent = `泡泡護盾 ${quest.shields}`;
    byId('shield-count').classList.toggle('charged', quest.shields > 0);
    byId('chest-count').lastElementChild.textContent = `寶箱 ${quest.skyChests.size} / ${STAGES.length}`;
  }

  const running = active && quest.state === 'run';
  const spirit = quest.stage.spirit;
  const distance = spirit.x - quest.x;
  const inReach = distance <= (spirit.action === 'smile' ? 280 : 95);
  const showCue = running && !quest.savedSpirits.has(spirit.id) && distance >= -60 && distance <= 365;
  const showCombo = running && quest.combo > 1;
  runWidgets.hidden = !showCue && !showCombo;
  rescueCue.hidden = !showCue;
  comboHUD.hidden = !showCombo;

  const nextCue = showCue ? `${spirit.id}/${inReach}/${method}` : '';
  if (cueKey !== nextCue) {
    cueKey = nextCue;
    const action = ACTIONS[spirit.action];
    const shortcut = method === 'camera' || touchCapable() ? '' : ` · ${action.keys}`;
    byId('cue-name').textContent = `${spirit.name}的泡泡`;
    const wording = method==='camera' ? spirit.hint : ['靠近時跳起','發射星光破泡泡','加速穿過泡泡'][quest.index];
    byId('cue-action').textContent = `${inReach ? spirit.now : wording}${shortcut}`;
    rescueCue.style.setProperty('--spirit', spirit.tint);
    rescueCue.classList.toggle('cue-ready', inReach);
  }

  if (showCombo) {
    const nextCombo = `${quest.combo}/${quest.multiplier}`;
    if (comboKey !== nextCombo) {
      comboKey = nextCombo;
      byId('combo-count').textContent = `${quest.combo} 連擊`;
      byId('combo-multiplier').textContent = `×${quest.multiplier}`;
      comboHUD.classList.toggle('bonus', quest.multiplier > 1);
    }
    byId('combo-fill').style.transform = `scaleX(${quest.comboTime / COMBO_SECONDS})`;
  }
}

function routeHint() {
  const face = method==='camera';
  const touch = !face && touchCapable();
  const jump=face?'張嘴':touch?'跳躍':'Space';
  const speed=face?'歪頭':touch?'加速':'Shift';
  const skill=face?'微笑':touch?'星光':'X';
  const floor=quest.support;
  if (quest.grounded && floor?.gap) {
    const distance=floor.end-quest.x;
    const long=floor.gap>175;
    if (distance<=quest.speed*(face ? .38 : .265) && distance>=0) {
      if (touch) return long ? '按住加速，現在跳！' : '現在跳！';
      return long ? `保持${speed} ＋ ${jump} 起跳！` : `${jump} 起跳！`;
    }
    if(long && distance<=quest.speed*.96 && distance>0) return `長坑洞 · ${touch?'按住加速':speed+'加速'}，準備跳！`;
  }
  if (quest.upperHint) return quest.upperHint;
  const vine=quest.stage.vines.find(v=>!quest.cleared.has(v.id) && v.x>quest.x && v.x-quest.x<quest.speed*1.25);
  if (vine && quest.skillCooldown===0 && !quest.waves.length) return `${skill} 清除${vine.paired?'雙重':''}藤蔓！`;
  if (quest.hintTime<=0) return '';
  if (touch && quest.hint===STAGES[0].hint) return '靠近平台邊緣時，按跳躍。';
  return face ? quest.hint : quest.hint.replace('張嘴',jump+' ').replace('微笑',skill+' ');
}

function updateHUD(now, inputs) {
  const stage = quest.index;
  const ready = camera.isReady(now);
  const active = !front;
  const count = active && quest.state === 'countdown';
  const percent = active ? Math.round(quest.progress * 100) : 0;
  const cameraText = camera.error ? '辨識中斷' : front === 'loading' ? '正在連接' : camera.stream
    ? (ready ? '已偵測到臉' : '請面向鏡頭') : '鏡頭關閉';
  const status = byId('camera-status');
  if (status.lastElementChild.textContent !== cameraText) status.lastElementChild.textContent = cameraText;
  status.classList.toggle('ready', ready);
  status.classList.toggle('warn', Boolean(camera.error || (camera.stream && !ready)));
  cameraView.classList.toggle('live', Boolean(camera.stream));

  const mode = method === 'camera' ? '鏡頭' : touches.size || touchCapable() ? '觸控' : '鍵盤';
  if (byId('input-mode').textContent !== mode) byId('input-mode').textContent = mode;
  for (const row of inputRows) {
    row.classList.toggle('active', Boolean(inputs[row.dataset.input]));
    const meter=row.querySelector('.expression-meter');
    const live=method==='camera' && ready && !!camera.expressions.smooth;
    meter.hidden=!live;
    if(live) {
      const {smooth,baseline,thresholds}=camera.expressions;
      const id=row.dataset.input;
      const value=id==='tilt'?Math.abs(smooth.angle-baseline.angle):smooth[id]-baseline[id];
      const target=id==='tilt'?thresholds.tilt:thresholds[id]-baseline[id];
      meter.firstElementChild.style.transform='scaleX('+Math.max(0,Math.min(1,value/target)).toFixed(2)+')';
    }
    const key = row.querySelector('kbd');
    key.hidden = method === 'camera' || touchCapable();
  }

  const resume = overlay.querySelector('[data-action="resume"],[data-action="retry"]');
  if (resume) resume.disabled = method === 'camera' && !ready;
  if (front === 'portrait') {
    const capture = overlay.querySelector('[data-action="capture"]');
    capture.disabled = !ready || !camera.photoLandmarks;
  }
  if (count) {
    const counter = byId('ready-count');
    const value = String(Math.max(1, Math.ceil(quest.count)));
    if (counter && counter.textContent !== value) counter.textContent = value;
  }

  const currentHudKey = [stage, active, quest.gems, quest.hearts, quest.maxHearts, Math.floor(quest.elapsed), percent, quest.state].join('/');
  if (hudKey !== currentHudKey) {
    hudKey = currentHudKey;
    byId('stage-label').textContent = `0${stage+1} / ${STAGES[stage].name}`;
    byId('stage-count').textContent = `關卡 0${stage+1} / 03`;
    byId('play-stats').hidden = !active;
    byId('arcade-id').hidden = active;
    byId('pause-button').hidden = !active || !['run', 'countdown', 'boss'].includes(quest.state);
    const hearts = byId('hearts');
    hearts.setAttribute('aria-label', `生命 ${quest.hearts} / ${quest.maxHearts}`);
    hearts.innerHTML = `<span aria-hidden="true">${'♥'.repeat(quest.hearts)}<span class="empty">${'♥'.repeat(quest.maxHearts-quest.hearts)}</span></span>`;
    byId('gem-count').textContent = quest.gems;
    byId('timer').textContent = timeText(quest.elapsed);
    byId('progress-number').textContent = `${percent}%`;
    const progress = byId('run-progress');
    progress.setAttribute('aria-valuenow', percent);
    progress.firstElementChild.style.width = `${percent}%`;
    for (const level of levelCards) {
      const isCurrent = Number(level.dataset.level) === stage;
      level.classList.toggle('current', isCurrent);
      if (isCurrent) level.setAttribute('aria-current', 'step');
      else level.removeAttribute('aria-current');
    }
  }

  byId('touch-controls').hidden = !(touchCapable() && method !== 'camera' &&
    ['run', 'boss', 'countdown'].includes(quest.state));
  const skill=byId('skill-status');
  skill.hidden=!active || quest.state!=='run';
  if (!skill.hidden) {
    const cooling=quest.skillCooldown>0;
    const text=cooling ? (Math.ceil(quest.skillCooldown*10)/10).toFixed(1)+' 秒':'星光就緒';
    if (byId('skill-time').textContent!==text) byId('skill-time').textContent=text;
    skill.classList.toggle('cooling',cooling);
    if(cooling) skill.style.setProperty('--charge',1-quest.skillCooldown/(character.cooldown??1.25));
  }
  const visibleHint = active && quest.state === 'run'
    ? routeHint()
    : '';
  hint.hidden = !visibleHint;
  if (hint.textContent !== visibleHint) hint.textContent = visibleHint;
  updateRescues(active);
}

function updateBoss() {
  const boss = quest.boss;
  const board = byId('boss-hud');
  const visible = quest.state === 'boss' && Boolean(boss);
  board.hidden = !visible;
  if (!visible) {
    if(bossKey) {
      bossKey='';
      document.querySelectorAll('[data-touch].target').forEach(el=>el.classList.remove('target'));
    }
    return;
  }
  const rounds = quest.bossRounds;
  const round = rounds[boss.round];
  const loot = byId('boss-loot');
  loot.hidden = !boss.starBurst;
  if (boss.starBurst) {
    const count = `✦ 星光幣 +${boss.starBurst.collected} / ${BOSS_ULTIMATE.stars}`;
    if (loot.textContent !== count) loot.textContent = count;
  }
  const label = {
    intro: '撲克臉大魔王登場！', point: '星光命中！',
    miss: boss.blocked ? '泡泡護盾擋住了撲克牌！' : '被撲克牌擊中了！',
    victory: boss.starBurst ? '星光大招擊破魔王！' : '魔王露出了笑容！',
  };
  const prompting = boss.phase === 'prompt';
  const controls = method === 'camera' ? 'camera' : touchCapable() ? 'touch' : 'keyboard';
  const touchNames = { neutral: '放開所有按鈕', tilt: '加速', jump: '跳躍', smile: '星光' };
  const actionLabel = id => controls === 'camera' ? ACTIONS[id].face : controls === 'touch' ? touchNames[id] : ACTIONS[id].keys;
  let prompt = label[boss.phase];
  let fill = 0;
  const timerText = byId('boss-time');
  if (prompting) {
    const id = round.sequence[boss.step];
    const action = actionLabel(id);
    const timer = `${Math.max(1, Math.ceil(boss.remaining))} 秒`;
    if (timerText.textContent !== timer) timerText.textContent = timer;
    const start = controls === 'camera' ? '放鬆' : `放開 ${action}`;
    if (round.hold) {
      const hold = controls === 'camera' ? '保持微笑' : `按住 ${action}`;
      prompt = boss.released ? `${hold} ${round.hold} 秒` : `先${start}，再蓄力`;
      fill = boss.hold / round.hold;
    } else {
      const steps = round.sequence.length > 1 ? `第 ${boss.step + 1} 步 · ` : '';
      const cue = controls === 'camera' || id === 'neutral' ? action : `按 ${action}`;
      prompt = steps + (boss.released ? cue : `先${start}，再做一次`);
      fill = boss.remaining / round.seconds;
    }
  }
  const key = `${boss.round}/${boss.phase}/${boss.step}/${controls}/${prompt}`;
  if (key !== bossKey) {
    bossKey = key;
    byId('boss-prompt').textContent = prompt;
    for(const button of document.querySelectorAll('[data-touch]')) {
      button.classList.toggle('target',prompting && round.sequence[boss.step]===button.dataset.touch);
    }
    byId('boss-cards').setAttribute('aria-label', `魔王剩 ${rounds.length - boss.round} 張牌`);
    byId('boss-cards').innerHTML = rounds.map((_, index) =>
      `<span aria-hidden="true" class="${index < boss.round ? 'gone' : index === boss.round && prompting ? 'current' : ''}">♠</span>`).join('');
    const sequence = byId('boss-sequence');
    sequence.hidden = !prompting || round.sequence.length < 2;
    sequence.innerHTML = sequence.hidden ? '' : round.sequence.map((id, index) => {
      const state = index < boss.step ? 'done' : index === boss.step ? 'current' : 'next';
      return `<span class="${state}" ${state === 'current' ? 'aria-current="step"' : ''}>${state === 'done' ? '✓' : index + 1} ${actionLabel(id)}</span>`;
    }).join('');
    timerText.hidden = !prompting;
    byId('boss-bar').hidden = !prompting;
  }
  byId('boss-fill').style.width = `${Math.max(0, Math.min(1, fill)) * 100}%`;
}

function updateMusic() {
  let track = null;
  if (!document.hidden && !dialog.open) {
    if (front === 'intro') track = STAGE_MUSIC[0];
    if (!front && ['countdown', 'run', 'boss'].includes(quest.state) && quest.boss?.phase !== 'victory') {
      track = quest.boss ? 'boss' : STAGE_MUSIC[quest.index];
    }
  }
  sound.updateMusic(track);
}

function roomAddress(room) {
  const url = new URL(location.href);
  if (room === 'lobby') url.searchParams.delete('room');
  else url.searchParams.set('room', room);
  if (demo) url.searchParams.set('demo', '1');
  else url.searchParams.delete('demo');
  history.replaceState(null, '', url);
  multiplayer.move(room);
  return url.href;
}

function showRoomMessage(message) {
  const item = byId('room-message');
  item.textContent = message;
  item.hidden = !message;
}

byId('room-invite').addEventListener('click', async () => {
  const room = multiplayer.room === 'lobby' ? randomCode(10) : multiplayer.room;
  const address = roomAddress(room);
  try {
    await navigator.clipboard.writeText(address);
    showRoomMessage('房間連結已複製。');
  } catch {
    showRoomMessage('朋友房已開啟，可以分享網址列的連結。');
  }
});
byId('room-lobby').addEventListener('click', () => {
  roomAddress('lobby');
  showRoomMessage('');
});

function playerSnapshot(now) {
  const state = NETWORK_STATES[quest.state];
  if (front || !state || (state === 'finish' && now > finishUntil)) return null;
  return {
    stage: quest.index, demo: quest.demo, state, character: quest.character.id,
    x: Math.round(quest.x), y: Math.round(quest.y), progress: Math.round(quest.progress * 100),
    air: !quest.grounded, boost: Boolean(quest.inputs.tilt),
  };
}

function updateOnlinePanel() {
  const { peers, room, more, status } = multiplayer;
  const players = [...peers.values()];
  const roomName = room === 'lobby' ? '公開房' : '朋友房';
  const signature = [status, room, more, ...players.map(player =>
    `${player.id}:${player.demo}:${player.stage}:${player.progress}:${player.state}:${player.character}`)].join('/');
  if (signature === onlineKey) return;
  onlineKey = signature;
  const ready = status === 'ready';
  const statusLabel = {
    local: '單人遊玩', connecting: '正在連線', offline: '連線中斷',
    ready: `${roomName} · ${players.length}${more ? '+' : ''} 位其他玩家`,
  };
  const statusItem = byId('online-status');
  if (statusItem.textContent !== statusLabel[status]) statusItem.textContent = statusLabel[status];
  statusItem.dataset.ready = String(ready);
  const empty = byId('online-empty');
  empty.hidden = ready && players.length > 0;
  empty.textContent = {
    local: '開啟公開網頁版即可連線。',
    connecting: '正在查看房間裡的玩家…',
    offline: '可以繼續遊玩，稍後會自動重試。',
    ready: '目前還沒有其他人在跑。',
  }[status];
  byId('online-tools').hidden = !multiplayer.endpoint;
  byId('room-lobby').hidden = room === 'lobby';
  byId('room-invite').textContent = room === 'lobby' ? '建立朋友房' : '複製房間連結';
  const roster = byId('online-players');
  roster.hidden = !ready || players.length === 0;
  roster.replaceChildren(...players.map(player => {
    const row = document.createElement('li');
    const name = document.createElement('strong');
    const location = document.createElement('span');
    name.style.setProperty('--peer', player.colors.main);
    name.textContent = `${getCharacter(player.character).name} ${player.label}`;
    const activity = PLAYER_STATUS[player.state] || `${player.progress}%`;
    location.textContent = `${player.demo ? '展示 · ' : ''}${STAGES[player.stage].name} ${activity}`;
    row.append(name, location);
    return row;
  }));
}

let lastPaint = -Infinity;
function frame(now) {
  // Menus and pauses do not need display-rate work. Keep camera sampling
  // and the actual run independent from the menu frame cap.
  if ((front==='home'||front==='intro'||quest.state==='paused' && !camera.stream) && now-previousTime<31) {
    requestAnimationFrame(frame);
    return;
  }
  const frameTime = now - previousTime;
  const dt = Math.min(.06, frameTime / 1000);
  previousTime = now;
  camera.scan(now, front === 'calibration', front === 'portrait',
    !front && method === 'camera' && quest.canCastUltimate);
  if (front === 'calibration' || front === 'gesture') updateCameraSetup();
  const input = getInput(now);
  if (!front) {
    const finishing = quest.state === 'boss' && quest.boss.phase === 'victory';
    if (!finishing && method === 'camera' && !camera.isReady(now, 1150)) quest.pause('camera');
    if (finishing || method !== 'camera' || camera.isReady(now, 250)) quest.tick(dt, input);
  }
  updateHUD(now, input);
  updateUltimate();
  updateBoss();
  updateMusic();
  if (!document.hidden) multiplayer.tick(now, playerSnapshot(now));
  updateOnlinePanel();
  const peers = front ? [] : multiplayer.nearby(now, quest.index, quest.demo, quest.x);
  if (!front || front==='home' || now-lastPaint>=60) {
    scene.draw(quest, reducedMotion.matches ? 1.2 : now / 1000, Boolean(front), peers);
    lastPaint=now;
  }
  requestAnimationFrame(frame);
}

updateOverlay();
requestAnimationFrame(frame);
