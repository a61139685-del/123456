import { UltimateGesture } from './gesture.mjs?v=14';

const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
const fresh = () => ({ tilt: false, jump: false, smile: false });
const abs = Math.abs;

export const CALIBRATION = [
  { key: 'neutral', label: '正常臉', text: '看向鏡頭、頭擺正，放鬆嘴巴與臉部。' },
  { key: 'tilt', label: '歪頭', text: '頭向左或右輕輕歪，保持約半秒。' },
  { key: 'jump', label: '張嘴', text: '頭回正，像說「啊」一樣自然張嘴。' },
  { key: 'smile', label: '微笑', text: '嘴巴放鬆後，像拍照一樣笑一下。' },
];

// Face Landmarker outer contour, clockwise from the forehead. Keep only
// the skin inside it, not the neck, hair or background of the camera frame.
const CONTOUR = [10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,
  152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109];

// Sample a small personal palette and keep the silhouette and expression
// from the snapshot. Use the same pixel eyes and blush as the animal sprites.
function stylize(g, image, features, transform) {
  const data=image.data;
  const tones=[];
  for (let i=0;i<data.length;i+=4) if(data[i+3]>215) tones.push(i);
  if(!tones.length) return;
  const value=i=>.30*data[i]+.59*data[i+1]+.11*data[i+2];
  tones.sort((a,b)=>value(a)-value(b));
  // A range of midtones avoids picking a single lip or shadow pixel.
  const skin=tones.slice(Math.floor(tones.length*.42),Math.ceil(tones.length*.86));
  const average=ch=>skin.reduce((sum,i)=>sum+data[i+ch],0)/skin.length;
  const palette=[average(0)+16,average(1)+11,average(2)+7];
  for(let i=0;i<data.length;i+=4){
    if(!data[i+3])continue;
    const x=i/4%26, y=Math.floor(i/104);
    const rim=data[i+3]<230;
    const shade=rim ? -25 : y>=20||x>19 ? -13 : y<=6&&x<15 ? 12 : 0;
    for(let k=0;k<3;k++) data[i+k]=palette[k]+shade*(k===2 ? .72 : 1);
    data[i+3]=data[i+3]<64 ? 0 : 255;
  }
  g.putImageData(image,0,0);
  const point=id=>{
    const p=transform.transformPoint(features[id]);
    return {x:p.x/4,y:p.y/4};
  };
  const box=(x,y,w,h,color)=>{
    g.fillStyle=color;g.fillRect(Math.round(x),Math.round(y),w,h);
  };
  const ink='#2c1938';
  const mouth=point(13), lower=point(14), left=point(61), right=point(291);
  const mouthX=Math.max(10,Math.min(16,(mouth.x+lower.x)/2)), mouthY=(mouth.y+lower.y)/2;
  const smile=mouthY-(left.y+right.y)/2>.25;
  const open=lower.y-mouth.y>.75;
  const eyes=[[33,133,159,145,105],[362,263,386,374,334]].map(([a,b,u,l,brow])=>({
    x:(point(a).x+point(b).x)/2,y:(point(a).y+point(b).y)/2,
    closed:point(l).y-point(u).y<.52, brow:point(brow).y,
  })).sort((a,b)=>a.x-b.x);
  for (const [i,eye] of eyes.entries()){
    const x=Math.max(7,Math.min(18,eye.x+(i?1:-1)*.65)), y=eye.y;
    box(x-1,Math.min(eye.brow,y-3),3,1,'#683f43');
    if(eye.closed) {
      box(x-1,y,3,1,ink); box(x,y-1,1,1,ink);
    } else {
      box(x-1,y-1,3,4,ink);
      box(x-1,y-1,1,1,'#fffdf1');box(x,y+1,1,1,'#995959');
    }
    box(x+(i?1:-3),y+3,3,1,'#ff8a81');
  }
  const nose=point(1);
  box(Math.max(8,Math.min(16,nose.x-1)),nose.y,2,1,'#80322e66');
  if(open){
    const h=Math.min(4,Math.max(2,Math.round(lower.y-mouth.y)));
    box(mouthX-2,mouthY-1,5,h,ink);box(mouthX-1,mouthY+h-2,3,1,'#ff8388');
    if(smile)box(mouthX-1,mouthY-1,3,1,'#fff8ec');
  }else{
    box(mouthX-1,mouthY,3,1,ink);
    box(mouthX-2,mouthY-(smile?1:0),1,1,ink);
    box(mouthX+2,mouthY-(smile?1:0),1,1,ink);
  }
}

export function makePortrait(photo, adjustment = 0, fine = false) {
  const { frame, x, y, roll, contour, faceHeight, faceWidth } = photo;
  const portrait = document.createElement('canvas');
  const density = fine ? 2 : 1;
  const pixels = portrait.width = portrait.height = 26 * density;
  const g = portrait.getContext('2d');
  // Work at four times the sprite resolution, then sample each pixel once.
  // This is called only for a new snapshot or a change in the preview.
  const sample = document.createElement('canvas');
  sample.width = sample.height = 104;
  const c = sample.getContext('2d');
  const scale = Math.min(104 / faceHeight, 92 / faceWidth);
  c.translate(52,52);
  c.scale(-scale,scale);
  c.rotate(-roll - adjustment*Math.PI/180);
  c.translate(-x,-y);
  c.drawImage(frame,0,0);
  // Soften the boundary on the inside of the measured contour. The outer
  // pixels fade into the character's own fur instead of a circular outline.
  const mask = document.createElement('canvas');
  mask.width = mask.height = 104;
  const m = mask.getContext('2d');
  const transform=c.getTransform();
  m.setTransform(transform);
  for (const inset of [.95,.90,.85,.80]) {
    m.beginPath();
    for (const point of contour) m.lineTo(x+(point.x-x)*inset, y+(point.y-y)*inset);
    m.closePath();
    m.globalAlpha = inset === .80 ? 1 : .4;
    m.fill();
  }
  c.resetTransform();
  c.globalCompositeOperation='destination-in';
  c.drawImage(mask,0,0);
  g.imageSmoothingQuality='high';
  g.drawImage(sample,0,0,pixels,pixels);
  const image=g.getImageData(0,0,pixels,pixels);
  const data=image.data;
  // Keep the person's skin tone. Simplify the shading, with a subtle warm
  // highlight and violet shadows matching the palette of the sprite.
  if (!fine) {
    stylize(g,image,photo.features,transform);
    return portrait;
  }
  const step = 6;
  for(let i=0; i<data.length; i+=4) {
    if (!data[i+3]) continue;
    const luma=.299*data[i]+.587*data[i+1]+.114*data[i+2];
    const light=Math.round(luma/step)*step;
    const lift=(light-luma)+(light-118)*.08;
    data[i]=data[i]+lift+7;
    data[i+1]=data[i+1]+lift+1;
    data[i+2]=data[i+2]+lift+14-light*.08;
  }
  g.putImageData(image,0,0);
  return portrait;
}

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
    this.lastDetection = -Infinity;
    this.lastSeen = -Infinity;
    this.error = null;
    this.photoFrame = null;
    this.photoLandmarks = null;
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
      this.lastDetection = -Infinity;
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
    this.photoFrame = null;
    this.photoLandmarks = null;
    this.lastSeen = -Infinity;
    this.expressions.reset();
    this.gesture.reset();
  }

  detect(source, now) {
    this.lastDetection = Math.max(now, this.lastDetection + .01);
    return this.detector.detectForVideo(source, this.lastDetection);
  }

  scan(now, calibrating, framing = false, canTriggerUltimate = false) {
    if (!canTriggerUltimate) this.gesture.disarm();
    if (!framing && this.photoFrame) {
      this.photoFrame = null;
      this.photoLandmarks = null;
    }
    if (!this.stream || !this.detector || this.error || this.video.readyState < 2) return false;
    if (now - this.lastScan < 57 || this.lastFrame === this.video.currentTime) return false;
    const scanGap = now - this.lastScan;
    if (scanGap > 220) this.gesture.loseFace();
    const dt = Math.min(.12, scanGap / 1000);
    this.lastScan = now;
    this.lastFrame = this.video.currentTime;

    let result;
    let source = this.video;
    if (framing) {
      const { videoWidth: width, videoHeight: height } = this.video;
      if (this.photoFrame?.width !== width || this.photoFrame?.height !== height) {
        this.photoFrame = document.createElement('canvas');
        this.photoFrame.width = width;
        this.photoFrame.height = height;
      }
      this.photoLandmarks = null;
      source = this.photoFrame;
      source.getContext('2d').drawImage(this.video, 0, 0);
    }
    try {
      result = this.detect(source, now);
    } catch (error) {
      this.error = error;
      this.lastSeen = -Infinity;
      this.expressions.loseFace();
      this.gesture.loseFace();
      return false;
    }
    const face = result.faceLandmarks[0];
    const categories = result.faceBlendshapes[0]?.categories;
    if (!face || !categories?.length) {
      this.gesture.loseFace();
      if (now - this.lastSeen > 220) this.expressions.loseFace();
      return true;
    }

    this.lastSeen = now;
    if (framing) this.photoLandmarks = face;
    const width = this.video.videoWidth;
    const height = this.video.videoHeight;
    const eyes = [face[33], face[263]];
    const angle = Math.atan2((eyes[1].y - eyes[0].y) * height, (eyes[1].x - eyes[0].x) * width) * 180 / Math.PI;
    const scores = {};
    for (const { categoryName, score } of categories) scores[categoryName] = score;
    this.gesture.observe(scores, dt, canTriggerUltimate);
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
    const landmarks = this.photoLandmarks;
    if (!this.photoFrame || !landmarks || !this.isReady(performance.now(), 350)) return null;
    const { width, height } = this.photoFrame;

    const eyes = [[33, 133], [362, 263]].map(([outer, inner]) => ({
      x: (landmarks[outer].x + landmarks[inner].x) * width / 2,
      y: (landmarks[outer].y + landmarks[inner].y) * height / 2,
    }));
    const roll = Math.atan2(eyes[1].y - eyes[0].y, eyes[1].x - eyes[0].x);
    const cos = Math.cos(roll);
    const sin = Math.sin(roll);
    const [left, right, top, chin] = [234, 454, 10, 152].map(index => {
      const { x, y } = landmarks[index];
      return { x: cos * x * width + sin * y * height, y: -sin * x * width + cos * y * height };
    });
    const limits = CONTOUR.map(i => cos*landmarks[i].x*width + sin*landmarks[i].y*height);
    const horizontal = (Math.min(...limits) + Math.max(...limits)) / 2;
    const vertical = (top.y + chin.y) / 2;
    const x = cos * horizontal - sin * vertical;
    const y = sin * horizontal + cos * vertical;
    const faceWidth = Math.abs(right.x-left.x);
    const faceHeight = Math.abs(chin.y-top.y);
    const faceSpan = Math.max(faceWidth, faceHeight);
    const contour = CONTOUR.map(index => ({
      x: landmarks[index].x * width, y: landmarks[index].y * height,
    }));
    const space = 2 * Math.min(x, y, width - x, height - y);
    if (space < faceSpan * 1.1 || faceHeight < 40 || faceWidth < 28) return null;
    const features={};
    for(const i of [1,13,14,33,61,105,133,145,159,263,291,334,362,374,386]){
      features[i]={x:landmarks[i].x*width,y:landmarks[i].y*height};
    }
    const frame = document.createElement('canvas');
    frame.width = width;
    frame.height = height;
    frame.getContext('2d').drawImage(this.photoFrame, 0, 0);
    return { frame, x, y, roll, contour, features, faceWidth, faceHeight };
  }
}
