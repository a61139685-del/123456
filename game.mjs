import { BOSS_ROUNDS, STANDARD_BOSS_ROUNDS, buildStage } from './levels.mjs?v=8';
import { getCharacter } from './characters.mjs?v=7';

export const PLAYER_X = 257;
export const MAX_HEARTS = 4;
export const COMBO_SECONDS = 1.85;
export const ULTIMATE_ENERGY = 28;
export const BOSS_ULTIMATE = Object.freeze({ stars: 60, firstArrival: .95, interval: .025 });
const GRAVITY = 1350;
const CRUMBLE_SECONDS = .67;
const ULTIMATE_STARS = 24;
const IDLE_INPUT = Object.freeze({ tilt: false, jump: false, smile: false, ultimate: false });
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export class Quest {
  constructor(onEvent = () => {}) {
    this.onEvent = onEvent;
    this.init(false, 'keyboard');
    this.state = 'home';
  }

  init(demo, method, characterId) {
    this.demo = demo;
    this.bossRounds = demo ? BOSS_ROUNDS : STANDARD_BOSS_ROUNDS;
    this.method = method;
    this.character = getCharacter(characterId);
    this.hearts = this.maxHearts;
    this.elapsed = 0;
    this.gems = 0;
    this.retries = 0;
    this.shields = 0;
    this.savedSpirits = new Set();
    this.skyChests = new Set();
    this.bestCombo = 0;
    this.ultimateEnergy = 0;
    this.ultimateStage = null;
    this.loadStage(0);
  }

  loadStage(index) {
    this.index = index;
    this.stage = buildStage(index, this.demo);
    this.collected = new Set();
    this.cleared = new Set();
    this.bridges = [];
    this.checkpoint = this.stage.flags[0];
    this.boss = null;
    this.resetPosition();
  }

  resetPosition() {
    this.x = this.checkpoint.x;
    this.y = this.checkpoint.y;
    this.vy = 0;
    this.speed = this.baseSpeed;
    this.grounded = true;
    this.support = this.stage.platforms[this.checkpoint.index];
    this.crumbleEnds = new Map();
    this.coyote = 0;
    this.buffer = 0;
    this.invincible = 0;
    this.skillCooldown = 0;
    this.skillBuffer = 0;
    this.waves = [];
    this.fx = [];
    this.inputs = { ...IDLE_INPUT };
    this.lastInput = { ...IDLE_INPUT };
    this.previousDistance = this.x;
    this.hint = '';
    this.hintTime = 0;
    this.combo = 0;
    this.comboTime = 0;
  }

  event(kind, data) {
    this.onEvent(kind, data);
  }

  announce(hint, time = 3) {
    this.hint = hint;
    this.hintTime = time;
  }

  countdown(next) {
    this.state = 'countdown';
    this.count = 3;
    this.lastCount = 4;
    this.countNext = next;
    this.lastInput = { ...IDLE_INPUT };
  }

  start() {
    this.countdown('run');
    this.announce(this.stage.info.hint, 4.6);
    this.event('state');
  }

  nextLevel() {
    this.hearts = Math.min(this.maxHearts, this.hearts + 1);
    this.loadStage(this.index + 1);
    this.start();
  }

  pause(reason = 'manual') {
    if (!['run', 'boss', 'countdown'].includes(this.state)) return;
    this.pausedFrom = this.state === 'countdown' ? this.countNext : this.state;
    this.pauseReason = reason;
    this.state = 'paused';
    this.event('state');
  }

  resume() {
    if (this.state !== 'paused') return;
    this.countdown(this.pausedFrom);
    this.event('state');
  }

  retry() {
    if (this.state !== 'failed') return;
    this.retries++;
    this.hearts = this.maxHearts;
    if (this.boss) {
      this.initBoss();
      this.countdown('boss');
      this.event('state');
    } else {
      this.resetPosition();
      this.start();
    }
  }

  get progress() {
    const total = Math.max(1, this.stage.exit - this.stage.flags[0].x);
    return clamp((this.x - this.stage.flags[0].x) / total, 0, 1);
  }

  get maxHearts() {
    return MAX_HEARTS + (this.character.extraHearts ?? 0);
  }

  get baseSpeed() {
    return this.stage.speed * (this.character.speed ?? 1);
  }

  get canCastUltimate() {
    const fightingBoss = this.state === 'boss' && this.boss && this.boss.phase !== 'victory';
    return (this.state === 'run' || fightingBoss) && this.ultimateStage === null && this.ultimateEnergy >= ULTIMATE_ENERGY;
  }

  castUltimate() {
    if (!this.canCastUltimate) return;
    this.ultimateStage = this.index;
    this.ultimateEnergy = 0;
    if (this.state === 'boss') {
      this.boss.starBurst = { elapsed: 0, collected: 0 };
      this.drape('beam', this.x + 27, this.y - 128, .57);
      this.drape('ultimate', this.x + 360, this.y - 128, 1.15);
      this.finishBoss();
      this.event('ultimate');
      return;
    }
    const groundY = this.stage.platforms[0].y;
    const { platforms, upper, vines, flags, floors, gems, exit } = this.stage;
    for (const [index, floor] of platforms.entries()) {
      const next = platforms[index + 1];
      if (next && floor.end < next.x) {
        this.bridges.push({ x: floor.end, end: next.x, y: groundY });
      }
      floor.y = groundY;
      floor.gap = 0;
    }
    floors.push(...this.bridges);
    for (const flag of flags) flag.y = groundY;
    upper.first.kind = 'upper';
    this.crumbleEnds.clear();
    for (const vine of vines) this.cleared.add(vine.id);
    if ((this.grounded && platforms.includes(this.support)) || this.y > groundY) {
      this.y = groundY;
      this.vy = 0;
    }

    const first = Math.min(exit - 2, this.x + 26);
    const length = Math.min(950, exit - 2 - first);
    for (let index = 0; index < ULTIMATE_STARS; index++) {
      const x = first + length * index / (ULTIMATE_STARS - 1);
      const y = groundY - 30 + (index % 3 - 1) * 8;
      gems.push({ id: gems.length, x, y, ultimate: true });
    }
    this.drape('ultimate', this.x, this.y - 33, 1.15);
    this.announce('星光大招！道路淨空，快收集出現的星光！', 3.2);
    this.event('ultimate');
  }

  get multiplier() {
    if (this.combo >= 10) return 3;
    if (this.combo >= 5) return 2;
    return 1;
  }

  crumbleProgress(floor) {
    const remaining = (this.crumbleEnds.get(floor) ?? Infinity) - this.elapsed;
    return clamp(1 - remaining / CRUMBLE_SECONDS, 0, 1);
  }

  get upperHint() {
    if (!this.grounded || this.skyChests.has(this.index)) return '';
    const { first, springs, jumpAt } = this.stage.upper;
    const spring = springs.find(pad => pad.floor === this.support &&
      pad.x - this.x >= -pad.radius && pad.x - this.x < 190);
    if (spring) {
      if (spring.x - this.x > spring.radius) {
        return spring.floor === first ? '前面是金色彈簧，踩上再跳！' : '想上二樓？靠近紫色彈簧再跳。';
      }
      return spring.floor === first ? '踏上金色彈簧，現在跳向高塔！' : '踩到彈簧了，現在跳上二樓！';
    }
    if (this.support === first) {
      if (first.kind === 'crumble') {
        return this.x >= jumpAt - 29 ? '跳台要碎了！跳向前方寶箱。' : '裂紋跳台踩久會碎，跟著箭頭跳！';
      }
      if (springs.length === 1 && this.x >= jumpAt - 29) return '沿箭頭再跳一次，前面有寶箱！';
    }
    return '';
  }

  rescue(spirit) {
    if (this.savedSpirits.has(spirit.id)) return;
    this.savedSpirits.add(spirit.id);
    this.shields++;
    this.drape('rescue', spirit.x, spirit.y, 1);
    this.announce(`救出${spirit.name}！獲得泡泡護盾`, 2.6);
    this.event('rescue');
  }

  collectGem(gem) {
    this.collected.add(gem.id);
    this.combo++;
    this.comboTime = COMBO_SECONDS;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.awardStars(this.multiplier);
    this.drape(this.multiplier > 1 ? 'combo' : 'gem', gem.x, gem.y, .48);
    if (!gem.ultimate || this.combo%4===0) this.gainText(this.multiplier, gem.x, gem.y);
    this.event('gem', this.combo);
  }

  gainText(points, x, y) {
    this.fx.push({ kind:'gain', x:x+20, y:y-66, points, age:0, time:.53 });
  }

  awardStars(points) {
    this.gems += points;
    if (this.ultimateStage === null) this.ultimateEnergy = Math.min(ULTIMATE_ENERGY, this.ultimateEnergy + points);
  }

  drape(kind, x, y, time) {
    this.fx.push({ kind, x, y, age: 0, time });
  }

  takeDamage() {
    this.combo = 0;
    this.comboTime = 0;
    if (this.shields > 0) {
      this.shields--;
      this.event('shield');
      return true;
    }
    this.hearts--;
    this.event('hurt');
    if (this.hearts <= 0) {
      this.state = 'failed';
      this.event('state');
    }
    return false;
  }

  hit() {
    const blocked = this.takeDamage();
    if (this.state === 'failed' || this.boss) return blocked;
    this.resetPosition();
    this.announce(blocked ? '泡泡護盾保住愛心！回到最近的旗幟' : '回到最近的旗幟，準備出發！', 3);
    this.countdown('run');
    this.event('state');
    return blocked;
  }

  cast(combo) {
    if (this.skillCooldown > 0) return;
    this.skillCooldown = this.character.cooldown ?? 1.25;
    this.waves.push({ x: this.x + 29, y: this.y - 48, life: combo ? 1.21 : .94, combo });
    this.drape(combo ? 'combo' : 'skill', this.x + 30, this.y - 26, .45);
    if (combo) this.announce('星光連招！', 1.4);
    this.event('skill');
  }

  tick(dt, input = IDLE_INPUT) {
    if (this.state === 'countdown') {
      this.count -= dt;
      const current = Math.ceil(this.count);
      if (current !== this.lastCount && current > 0) {
        this.lastCount = current;
        this.event('count');
      }
      if (this.count <= 0) {
        this.state = this.countNext;
        this.lastInput = { ...input };
        this.event('go');
        this.event('state');
      }
      return;
    }
    if (this.state !== 'run' && this.state !== 'boss') return;

    this.elapsed += dt;
    this.comboTime = Math.max(0, this.comboTime - dt);
    if (this.comboTime === 0) this.combo = 0;
    this.hintTime = Math.max(0, this.hintTime - dt);
    this.invincible = Math.max(0, this.invincible - dt);
    this.skillCooldown = Math.max(0, this.skillCooldown - dt);
    this.fx = this.fx.filter(effect => {
      effect.age += dt;
      return effect.age < effect.time;
    });
    const jumpPressed = input.jump && !this.lastInput.jump;
    const smilePressed = input.smile && !this.lastInput.smile;
    const comboPressed = input.smile && input.tilt && !(this.lastInput.smile && this.lastInput.tilt);
    const ultimatePressed = input.ultimate && !this.lastInput.ultimate;
    this.lastInput = { ...input };
    this.inputs = { ...input };

    if (ultimatePressed) this.castUltimate();
    if (this.state === 'boss') {
      this.bossTick(dt, input);
      return;
    }
    // Bound each physics step so slow camera frames don't shorten jumps.
    // Only the first step may consume an input edge.
    const steps = Math.max(1, Math.ceil(dt * 90));
    for (let i=0; i<steps && this.state==='run'; i++) {
      this.runTick(dt/steps, input, i===0 && jumpPressed, i===0 && smilePressed, i===0 && comboPressed);
    }
  }

  runTick(dt, input, jumpPressed, smilePressed, comboPressed) {
    const baseSpeed = this.baseSpeed;
    const targetSpeed = input.tilt ? baseSpeed * 1.52 : baseSpeed;
    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 13);
    this.skillBuffer = smilePressed || comboPressed ? .12 : Math.max(0, this.skillBuffer-dt);
    if (this.skillBuffer > 0 && this.skillCooldown <= 0) {
      this.cast(input.tilt);
      this.skillBuffer = 0;
    }
    this.coyote = this.grounded ? .115 : Math.max(0, this.coyote - dt);
    this.buffer = jumpPressed ? .16 : Math.max(0, this.buffer - dt);
    if (this.buffer > 0 && this.coyote > 0) {
      const spring = this.grounded && this.stage.upper.springs.find(pad =>
        pad.floor === this.support && Math.abs(pad.x - this.x) <= pad.radius);
      const longJump = this.support?.gap > 175 && this.x > this.support.end - 90 && this.x <= this.support.end + 20;
      const jumpPower = (longJump ? 625 : 565) * (this.character.jump ?? 1);
      this.vy = -(spring ? spring.power : jumpPower);
      this.grounded = false;
      this.coyote = 0;
      this.buffer = 0;
      this.drape(spring ? 'spring' : 'dust', this.x - 9, this.y, spring ? .55 : .26);
      this.event(spring ? 'spring' : 'jump');
    }

    const previousY = this.y;
    this.previousDistance = this.x;
    this.x += this.speed * dt;
    this.grounded = false;
    this.vy += GRAVITY * dt;
    this.y += this.vy * dt;
    if (this.vy >= 0) {
      const platform = this.stage.floors.find(segment =>
        this.x >= segment.x - 11 && this.x <= segment.end + 8 &&
        previousY <= segment.y + 2 && this.y >= segment.y &&
        (this.crumbleEnds.get(segment) ?? Infinity) > this.elapsed);
      if (platform) {
        this.grounded = true;
        this.support = platform;
        this.y = platform.y;
        if (this.vy > 200) this.drape('dust', this.x - 12, this.y, .23);
        this.vy = 0;
        if (platform.kind === 'crumble' && !this.crumbleEnds.has(platform)) {
          this.crumbleEnds.set(platform, this.elapsed + CRUMBLE_SECONDS);
          this.event('crack');
        }
      }
    }
    if (this.y > 557) {
      this.hit();
      return;
    }

    for (const flag of this.stage.flags) {
      if (flag.index <= this.checkpoint.index || this.x < flag.x) continue;
      this.checkpoint = flag;
      const recovered = this.hearts < this.maxHearts;
      this.hearts = Math.min(this.maxHearts, this.hearts + 1);
      this.event('checkpoint');
      this.announce(recovered ? '已到旗幟 · 回復 1 顆心' : '已到旗幟 · 進度已保存', 1.8);
    }

    const spirit = this.stage.spirit;
    if (Math.abs(this.x - spirit.x) <= 60) {
      if (spirit.action === 'jump' && this.y <= spirit.ground - 38) this.rescue(spirit);
      if (spirit.action === 'tilt' && input.tilt) this.rescue(spirit);
    }

    for (const wave of this.waves) {
      const before = wave.x;
      wave.x += (wave.combo ? 750 : 690) * dt;
      wave.y += (362 - wave.y) * Math.min(1, dt * 9);
      wave.life -= dt;
      if (spirit.action === 'smile' && before - 28 <= spirit.x && wave.x + 28 >= spirit.x) this.rescue(spirit);
      for (const vine of this.stage.vines) {
        if (!this.cleared.has(vine.id) && before - 38 <= vine.x && wave.x + 39 >= vine.x) {
          this.cleared.add(vine.id);
          this.drape('burst', vine.x, vine.y - 37, .62);
          this.event('clear');
        }
      }
    }
    this.waves = this.waves.filter(wave => wave.life > 0);

    for (const vine of this.stage.vines) {
      const close = Math.abs(this.x - vine.x) < 26;
      if (!close || this.y < vine.y - 74 || this.y > vine.y + 27 || this.cleared.has(vine.id) || this.invincible > 0) continue;
      this.cleared.add(vine.id);
      const blocked = this.takeDamage();
      this.drape(blocked ? 'shield' : 'hurt', this.x, this.y - 35, .48);
      this.invincible = 1.2;
      if (this.state === 'failed') return;
      if (blocked) this.announce('泡泡護盾擋住了藤蔓！', 1.7);
    }

    for (const gem of this.stage.gems) {
      if (this.collected.has(gem.id) || Math.abs(gem.x - this.x) > 26 || Math.abs(gem.y - (this.y - 29)) > 26) continue;
      this.collectGem(gem);
    }

    const { chest } = this.stage.upper;
    if (!this.skyChests.has(this.index) && Math.abs(chest.x - this.x) <= 31 && Math.abs(chest.y - (this.y - 29)) <= 32) {
      this.skyChests.add(this.index);
      this.awardStars(chest.reward);
      this.gainText(chest.reward, chest.x, chest.y);
      this.drape('chest', chest.x, chest.y, .9);
      this.announce(`找到二樓寶箱！星光 +${chest.reward}`, 2.6);
      this.event('chest');
    }

    const nextPlatform = this.stage.platforms.find(platform => platform.end >= this.x && platform.x <= this.x + 175);
    const doubleVines = this.stage.vines.some(vine =>
      vine.paired && !this.cleared.has(vine.id) && vine.x - this.x > 115 && vine.x - this.x < 345);
    if (doubleVines && this.hintTime <= 0) {
      this.announce('雙重藤蔓！一發星光可以穿過兩道', 1.9);
    } else if (nextPlatform?.gap > 180 && nextPlatform.end - this.x < 320 && nextPlatform.end - this.x > 135 && this.hintTime <= 0) {
      this.announce('長坑洞前先加速，跳起後保持到落地。', 1.9);
    } else if (this.ultimateStage !== this.index && this.stage.info.narrowHint && nextPlatform &&
      nextPlatform.end - nextPlatform.x < 440 && this.hintTime <= 0) {
      this.announce(this.stage.info.narrowHint, 1.7);
    }

    if (this.x < this.stage.exit) return;
    if (this.index === 2) {
      this.x = this.stage.exit;
      this.y = 418;
      this.hearts = this.maxHearts;
      this.initBoss();
      this.state = 'boss';
      this.event('boss');
    } else {
      this.state = 'between';
      this.event('clear');
    }
    this.event('state');
  }

  initBoss() {
    this.x = this.stage.exit;
    this.y = 418;
    this.fx = [];
    this.waves = [];
    this.boss = { round: 0, step: 0, phase: 'intro', remaining: 1.8, stable: 0, released: false, hold: 0 };
    this.hint = '';
    this.hintTime = 0;
  }

  bossTick(dt, input) {
    const boss = this.boss;
    if (boss.phase === 'victory') {
      boss.remaining -= dt;
      const burst = boss.starBurst;
      if (burst) {
        burst.elapsed += dt;
        const { stars, firstArrival, interval } = BOSS_ULTIMATE;
        const next = clamp(1 + Math.floor((burst.elapsed - firstArrival) / interval), 0, stars);
        if (next > burst.collected) {
          this.awardStars(next - burst.collected);
          if (Math.floor(next / 12) > Math.floor(burst.collected / 12)) this.event('gem', Math.floor(next / 12));
          burst.collected = next;
        }
      }
      if (boss.remaining <= 0) {
        this.state = 'victory';
        this.event('victory');
        this.event('state');
      }
      return;
    }
    if (boss.phase !== 'prompt') {
      boss.remaining -= dt;
      if (boss.remaining <= 0) {
        boss.phase = 'prompt';
        boss.step = 0;
        boss.stable = 0;
        boss.hold = 0;
        const next = this.bossRounds[boss.round];
        boss.remaining = next.seconds;
        const first = next.sequence[0];
        boss.released = !(first === 'smile' || next.perStep) || !input[first];
        this.event('count');
      }
      return;
    }

    const round = this.bossRounds[boss.round];
    const action = round.sequence[boss.step];
    const correct = action === 'neutral' ? !input.tilt && !input.jump && !input.smile : Boolean(input[action]);
    boss.remaining -= dt;
    if (!correct) boss.released = true;

    if (round.hold) {
      boss.hold = correct && boss.released ? boss.hold + dt : 0;
      if (boss.hold >= round.hold) {
        this.bossPoint();
        return;
      }
    } else {
      boss.stable = correct && boss.released ? boss.stable + dt : 0;
      const holdTime = action === 'neutral' ? .42 : .13;
      const tapped = action !== 'neutral' && this.method !== 'camera' && correct && boss.released;
      if (tapped || boss.stable >= holdTime) {
        if (boss.step < round.sequence.length - 1) {
          boss.step++;
          boss.stable = 0;
          boss.released = !input[round.sequence[boss.step]];
          if (round.perStep) boss.remaining = round.seconds;
          this.event('skill');
        } else {
          this.bossPoint();
          return;
        }
      }
    }
    if (boss.remaining > 0) return;
    this.drape('enemy', this.x + 355, this.y - 120, .7);
    boss.blocked = this.hit();
    if (this.state !== 'failed') {
      if (boss.blocked) this.drape('shield', this.x, this.y - 35, .7);
      boss.phase = 'miss';
      boss.remaining = .87;
    }
  }

  bossPoint() {
    const boss = this.boss;
    boss.round++;
    this.drape('beam', this.x + 27, this.y - 45, .65);
    if (boss.round === this.bossRounds.length) {
      this.finishBoss();
    } else {
      boss.phase = 'point';
      boss.remaining = .82;
    }
    this.event('clear');
  }

  finishBoss() {
    this.boss.round = this.bossRounds.length;
    this.boss.phase = 'victory';
    this.boss.remaining = 2.7;
    this.drape('final', this.x + 360, this.y - 145, this.boss.remaining);
  }
}
