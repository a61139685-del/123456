import { UltimateGesture } from './gesture.mjs?v=10';

const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
const fresh = () => ({ tilt: false, jump: false, smile: false });
const abs = Math.abs;

export const CALIBRATION = [
  { key: 'neutral', label: '正常臉', text: '看向鏡頭、頭擺正，放鬆嘴巴與臉部。' },
  { key: 'tilt', label: '歪頭', text: '頭向左或右輕輕歪，保持約半秒。' },
  { key: 'jump', label: '張嘴', text: '頭回正，像說「啊」一樣自然張嘴。' },
  { key: 'smile', label: '微笑', text: '嘴巴放鬆後，像拍照一樣笑一下。' },
];

export class Expressions {
  constructor() {
    this.reset();
  }

  reset() {
    this.baseline = { angle: 0, jump: 0, smile: 0 };
    this.thresholds = { tilt: 11, jump: .22, smile: .35 };
    this.smooth = null;
    this.active = fresh();
    this.step = 0;
    this.meter = 0;
    this.samples = [];
  }

  loseFace() {
    this.smooth = null;
    this.active = fresh();
    this.meter = 0;
    this.samples = [];
  }

  observe(raw) {
    const sample = this.smooth || raw;
    this.smooth = {
      angle: sample.angle + (raw.angle - sample.angle) * .50,
      jump: sample.jump + (raw.jump - sample.jump) * .57,
      smile: sample.smile + (raw.smile - sample.smile) * .53,
    };
    const values = {
      tilt: abs(this.smooth.angle - this.baseline.angle),
      jump: this.smooth.jump,
      smile: this.smooth.smile,
    };
    for (const key of Object.keys(this.active)) {
      const release = key === 'tilt' ? 3 : .07;
      this.active[key] = values[key] >= this.thresholds[key] - (this.active[key] ? release : 0);
    }
    return values;
  }

  calibrate(values, dt) {
    const step = CALIBRATION[this.step];
    if (!step) return;
    const neutral = abs(this.smooth.angle) < 15 && this.smooth.jump < .24 && this.smooth.smile < .55;
    const qualifies = {
      neutral,
      tilt: values.tilt >= 10,
      jump: values.jump - this.baseline.jump >= .14 && values.jump >= .16,
      smile: values.smile - this.baseline.smile >= .16 && values.smile >= .22,
    }[step.key];
    if (!qualifies) {
      this.meter = 0;
      this.samples = [];
      return;
    }
    this.samples.push({ ...this.smooth, tilt: values.tilt });
    this.meter += dt;
    if (this.meter < .52) return;

    const average = key => this.samples.reduce((sum, sample) => sum + sample[key], 0) / this.samples.length;
    if (step.key === 'neutral') {
      this.baseline = { angle: average('angle'), jump: average('jump'), smile: average('smile') };
    } else {
      const key = step.key;
      const low = key === 'tilt' ? 0 : this.baseline[key];
      const desired = low + (average(key) - low) * .61;
      this.thresholds[key] = key === 'tilt'
        ? clamp(desired, 7, 16)
        : clamp(desired, low + .08, Math.max(low + .1, key === 'jump' ? .44 : .65));
    }
    this.meter = 0;
    this.step++;
    this.samples = [];
  }
}

export class FaceCamera {
  constructor(video) {
    this.video = video;
    this.expressions = new Expressions();
    this.gesture = new UltimateGesture();
    this.token = 0;
    this.lastFrame = -1;
    this.lastScan = -Infinity;
    this.lastSeen = -Infinity;
    this.face = null;
    this.error = null;
  }

  async start() {
    this.stop();
    const token = this.token;
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('鏡頭需要使用 HTTPS 或本機網址 localhost。請改用鍵盤，或用 Chrome 開啟本機版。');
    }

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 }, frameRate: { ideal: 24, max: 30 } },
      });
    } catch (error) {
      if (this.token !== token) return false;
      const message = {
        NotAllowedError: '鏡頭未獲授權。可在瀏覽器網址列允許鏡頭，或切換鍵盤。',
        NotFoundError: '找不到鏡頭。接上鏡頭後可以重試，或用鍵盤開始。',
        NotReadableError: '鏡頭可能正被其他程式使用。關閉佔用程式後再試。',
      }[error.name] || '無法開啟鏡頭。可以用鍵盤開始冒險。';
      throw new Error(message, { cause: error });
    }
    if (this.token !== token) {
      stream.getTracks().forEach(track => track.stop());
      return false;
    }
    this.stream = stream;
    this.video.srcObject = stream;
    try {
      await this.video.play();
      this.modelPromise ??= this.loadModel().catch(error => {
        this.modelPromise = null;
        throw error;
      });
      const detector = await this.modelPromise;
      if (this.token !== token) return false;
      this.detector = detector;
      this.lastFrame = -1;
      this.lastScan = -Infinity;
      this.lastSeen = -Infinity;
      return true;
    } catch (error) {
      if (this.token !== token) return false;
      this.stop();
      throw new Error('辨識引擎未能啟動。可重試一次，或先用鍵盤遊玩。', { cause: error });
    }
  }

  async loadModel() {
    const { FaceLandmarker, FilesetResolver } = await import('./vendor/vision_bundle.mjs');
    const files = await FilesetResolver.forVisionTasks(new URL('./vendor/wasm', import.meta.url).href);
    return FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: new URL('./vendor/face_landmarker.task', import.meta.url).href },
      runningMode: 'VIDEO',
      numFaces: 1,
      outputFaceBlendshapes: true,
      minFaceDetectionConfidence: .55,
      minFacePresenceConfidence: .55,
      minTrackingConfidence: .55,
    });
  }

  stop() {
    this.token++;
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = null;
    this.video.pause();
    this.video.srcObject = null;
    this.error = null;
    this.face = null;
    this.lastSeen = -Infinity;
    this.expressions.reset();
    this.gesture.reset();
  }

  scan(now, calibrating) {
    if (!this.stream || !this.detector || this.error || this.video.readyState < 2) return false;
    if (now - this.lastScan < 57 || this.lastFrame === this.video.currentTime) return false;
    const dt = Math.min(.12, (now - this.lastScan) / 1000);
    this.lastScan = now;
    this.lastFrame = this.video.currentTime;

    let result;
    try {
      result = this.detector.detectForVideo(this.video, now);
    } catch (error) {
      this.error = error;
      this.face = null;
      this.lastSeen = -Infinity;
      this.expressions.loseFace();
      this.gesture.loseFace();
      return false;
    }
    const face = result.faceLandmarks[0];
    const categories = result.faceBlendshapes[0]?.categories;
    if (!face || !categories?.length) {
      this.face = null;
      if (now - this.lastSeen > 220) {
        this.expressions.loseFace();
        this.gesture.loseFace();
      }
      return true;
    }

    this.face = face;
    this.lastSeen = now;
    const width = this.video.videoWidth;
    const height = this.video.videoHeight;
    const eyes = [face[33], face[263]];
    const angle = Math.atan2((eyes[1].y - eyes[0].y) * height, (eyes[1].x - eyes[0].x) * width) * 180 / Math.PI;
    const scores = {};
    for (const { categoryName, score } of categories) scores[categoryName] = score;
    this.gesture.observe(scores, dt);
    const jump = scores.jawOpen ?? 0;
    const smile = ((scores.mouthSmileLeft ?? 0) + (scores.mouthSmileRight ?? 0)) / 2;
    const values = this.expressions.observe({ angle, jump, smile });
    if (calibrating) this.expressions.calibrate(values, dt);
    return true;
  }

  isReady(now, tolerance = 500) {
    return now - this.lastSeen < tolerance;
  }

  capture() {
    if (!this.face || !this.isReady(performance.now())) return null;
    const { videoWidth: width, videoHeight: height } = this.video;
    const top = this.face[10], bottom = this.face[152], nose = this.face[1];
    const [leftEye, rightEye] = [this.face[33], this.face[263]];
    const eyeCenter = (leftEye.x + rightEye.x) / 2;
    const roll = Math.atan2((rightEye.y - leftEye.y) * height, (rightEye.x - leftEye.x) * width);
    const faceHeight = Math.hypot((bottom.y - top.y) * height, (bottom.x - top.x) * width);
    const size = clamp(faceHeight * 1.43, 55, Math.min(width, height));
    const centerX = (eyeCenter + nose.x) / 2 * width;
    const centerY = (top.y + bottom.y) / 2 * height;
    const portrait = document.createElement('canvas');
    portrait.width = 144;
    portrait.height = 144;
    const context = portrait.getContext('2d');
    const pixels = portrait.width / size;
    context.translate(portrait.width / 2, portrait.height / 2);
    context.scale(-pixels, pixels);
    context.rotate(-roll);
    context.drawImage(this.video, -centerX, -centerY);
    return portrait;
  }
}
