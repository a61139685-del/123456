import { model, studio } from "./figure.mjs?v=atelier1";
import { museum, source } from "./museum.mjs?v=atelier1";
import { Challenge } from "./challenge.mjs?v=atelier1";
import { galleryAudio } from "./audio.mjs?v=atelier1";
import { AnswerHold, handNumber } from "./fingers.mjs";
import { demoPose, ease, mirroredPoints, prepare, Round } from "./pose.mjs?v=atelier1";

const el = Object.fromEntries([...document.querySelectorAll("[id]")].map((node) => [node.id, node]));
const audio = galleryAudio(el.musicSetting, el.effectsSetting);
async function catalog() {
  try {
    return prepare(await (await fetch("./works.json?v=challenge1")).json());
  } catch (error) {
    el.entryStatus.textContent = "作品清單載入失敗，請檢查網路。";
    const retry = document.createElement("button");
    retry.textContent = "重新載入";
    retry.className = "outline";
    retry.onclick = () => location.reload();
    el.entryStatus.append(retry);
    throw error;
  }
}
const works = await catalog();
const gallery = museum(el, works);
const { canvas, video } = el;
const ctx = canvas.getContext("2d", { alpha: false });
const bones = [
  [0, 1],
  [0, 2],
  [1, 2],
  [1, 3],
  [2, 4],
  [3, 5],
  [4, 6],
];
const points = [0, 11, 12, 13, 14, 15, 16];
const motion = !matchMedia("(prefers-reduced-motion: reduce)").matches;
let trackerPromise, tracker, stream, frameId, pose, round, art, picture, answer;
let mode = "",
  demoIndex = 0,
  ticket = 0,
  view = false;
let started,
  revealed,
  timestamp = 0,
  lastVideo = -1,
  lastInference = -Infinity;
const trail = [];
const answerHold = new AnswerHold();
let visionPromise,
  handTracker,
  handPromise,
  handFailed = false;
let advance,
  uncover,
  missing = "",
  lastDraw = -Infinity;
let lastHandFrame = -1,
  lastHandAt = -Infinity;

const challenge = new Challenge(
  el,
  {
    begin: () => reset(),
    tick: () => audio.play("tick"),
    completed: (ids) => {
      if (mode && mode !== "demo") gallery.collect(ids);
      audio.play("match");
    },
    results: (list, ids) => gallery.cards(el.resultWorks, list, ids),
    problem: (message) => {
      challenge.hooks.exit();
      el.entryStatus.textContent = message + " 請重新邀請好友。";
    },
    exit: () => {
      challenge.clear();
      if (location.hash) history.replaceState(null, "", location.pathname + location.search);
      entry();
      el.soloChallenge.focus({ preventScroll: true });
    },
    finish: () => {
      audio.stop();
      release();
      art = picture = null;
      el.museum.close();
      el.stage.hidden = el.opponent.hidden = el.puzzleProgress.hidden = true;
      el.panel.hidden = true;
      window.scrollTo(0, 0);
      el.handAnswer.hidden = true;
      el.results.hidden = false;
      el.view.hidden = el.stop.hidden = true;
    },
  },
  works,
);

function status(message) {
  if (el.status.textContent !== message) el.status.textContent = message;
}

function stopAdvance() {
  clearInterval(advance);
  el.auto.hidden = true;
}
function release() {
  clearTimeout(uncover);
  stopAdvance();
  el.loading.hidden = true;
  el.gallery.removeAttribute("data-portrait");
  ticket++;
  cancelAnimationFrame(frameId);
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
  video.srcObject = null;
  mode = "";
  lastVideo = -1;
  lastInference = -Infinity;
  lastHandFrame = -1;
  lastHandAt = -Infinity;
}

function entry() {
  audio.stop();
  release();
  reset();
  el.gallery.dataset.screen = "entry";
  el.entry.hidden = el.cover.hidden = false;
  el.stage.hidden = el.panel.hidden = canvas.hidden = el.opponent.hidden = true;
  el.gallery.removeAttribute("data-room");
  el.collection.hidden = !!challenge.kind;
  window.scrollTo(0, 0);
}

function setup(kind) {
  release();
  mode = kind;
  audio.start();
  pose = null;
  reset();
  el.gallery.dataset.screen = "play";
  el.entry.hidden = el.cover.hidden = true;
  el.stage.hidden = el.panel.hidden = canvas.hidden = el.stop.hidden = false;
  el.collection.hidden = true;
  challenge.enterPlay(kind);
  window.scrollTo(0, 0);
  el.stop.textContent = kind === "camera" ? "關閉鏡頭" : kind === "manual" ? "離開" : "結束示範";
  const source = kind === "camera" ? "即時鏡頭" : kind === "manual" ? "手動" : "示範模式";
  el.mode.textContent = challenge.cooperative ? "你・" + challenge.puzzle.side + "側" : source;
  ctx.fillStyle = "#211f19";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return ticket;
}

async function loadTracker() {
  if (!trackerPromise) {
    trackerPromise = (async () => {
      const {
        vision: { PoseLandmarker },
        wasm,
      } = await loadVision();
      return PoseLandmarker.createFromOptions(wasm, {
        baseOptions: { modelAssetPath: "./vendor/pose.task" },
        runningMode: "VIDEO",
        numPoses: 1,
      });
    })().catch((error) => {
      trackerPromise = null;
      throw error;
    });
  }
  return trackerPromise;
}

function loadVision() {
  visionPromise ||= (async () => {
    const vision = await import("./vendor/vision_bundle.mjs");
    const wasm = await vision.FilesetResolver.forVisionTasks("./vendor/wasm");
    return { vision, wasm };
  })().catch((error) => {
    visionPromise = null;
    throw error;
  });
  return visionPromise;
}

function prepareHands() {
  if (handPromise || handTracker) return handPromise;
  handFailed = false;
  handPromise = (async () => {
    const {
      vision: { HandLandmarker },
      wasm,
    } = await loadVision();
    handTracker = await HandLandmarker.createFromOptions(wasm, {
      baseOptions: { modelAssetPath: "./vendor/hand.task" },
      runningMode: "VIDEO",
      numHands: 2,
      minHandDetectionConfidence: 0.6,
      minHandPresenceConfidence: 0.65,
    });
  })()
    .catch(() => {
      handFailed = true;
    })
    .finally(() => {
      handPromise = null;
    });
  return handPromise;
}

async function startCamera() {
  const token = setup("camera");
  el.loading.hidden = false;
  el.loading.textContent = "等待相機權限";
  status("請在瀏覽器允許使用相機。");
  let ready = false;
  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("相機功能需要 HTTPS 和支援鏡頭的瀏覽器。");
    }
    const input = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "user" }, width: { ideal: 1280 }, height: { ideal: 720 } },
    });
    if (token !== ticket) {
      input.getTracks().forEach((track) => track.stop());
      return;
    }
    stream = input;
    stream.getVideoTracks()[0]?.addEventListener("ended", () => {
      if (token === ticket) {
        if (challenge.kind && challenge.ready) challenge.finish("鏡頭已中斷，保留目前分數。");
        else {
          entry();
          el.entryStatus.textContent = "鏡頭已中斷，可以重開鏡頭或試玩示範。";
        }
      }
    });
    video.srcObject = input;
    await video.play();
    if (token !== ticket) return;
    ready = true;
    el.loading.textContent = "準備姿勢辨識…";
    status("第一次載入需要一點時間，請讓臉和手腕入鏡。");
    frameId = requestAnimationFrame(draw);
    const detector = await loadTracker();
    if (token !== ticket) return;
    tracker = detector;
    const hands = challenge.cooperative ? null : prepareHands();
    if (hands && challenge.kind) {
      el.loading.textContent = "準備手勢辨識…";
      await hands;
      if (token !== ticket) return;
    }
    el.loading.hidden = true;
    challenge.prepare();
    status("做一個動作，再停住約一秒。");
  } catch (error) {
    if (token !== ticket) return;
    entry();
    if (ready) el.entryStatus.textContent = "姿勢模型載入失敗，請重開鏡頭或試玩示範。";
    else if (error.name === "NotAllowedError")
      el.entryStatus.textContent = "相機權限未開啟。請在網址列允許相機，或試玩示範。";
    else if (error.name === "NotFoundError" || error.name === "NotReadableError")
      el.entryStatus.textContent = "讀不到鏡頭。請確認鏡頭已連接，其他程式也已關閉鏡頭。";
    else el.entryStatus.textContent = "相機無法開啟。你可以先試玩示範。";
  }
}

function reset() {
  clearTimeout(uncover);
  stopAdvance();
  el.enlarge.hidden = true;
  el.gallery.removeAttribute("data-question");
  el.meter.hidden = false;
  el.handMeter.value = 0;
  el.handLabel.textContent = "先放下手或握拳，再比 1、2 或 3。";
  art = picture = null;
  answer = null;
  view = false;
  canvas.classList.remove("inset");
  trail.length = 0;
  answerHold.reset();
  el.handAnswer.hidden = true;
  started = performance.now();
  round = new Round(mode === "camera" ? pose : null, mode === "demo");
  el.step.textContent = "姿勢配對";
  el.title.textContent = "做出你的動作";
  el.prompt.textContent = "讓臉、雙肩、手肘和手腕入鏡，做一個姿勢後停住約一秒。";
  if (mode === "demo") {
    el.title.textContent = "觀察示範姿勢";
    el.prompt.textContent = "定格一秒後，從畫裡找線索。點選答案或按 1、2、3。";
  }
  el.meter.value = 0;
  el.credit.hidden = el.view.hidden = el.original.hidden = el.next.hidden = true;
  el.source.hidden = el.feedback.hidden = el.choices.hidden = true;
  el.choices.replaceChildren();
  if (mode) canvas.hidden = false;
}

function next() {
  if (!art || !mode || !challenge.canPlay()) return;
  if (el.museum.open) el.museum.close();
  window.scrollTo(0, 0);
  audio.play("next");
  if (mode === "demo") demoIndex = (demoIndex + 1) % works.length;
  reset();
}

function reveal(match) {
  art = match.art;
  audio.play("match");
  const selected = art;
  const token = round;
  el.gallery.setAttribute("data-question", "");
  el.meter.hidden = true;
  el.step.textContent = challenge.track.has(art.id) ? "這幅作品已得過分" : "找到最像的作品";
  el.title.textContent = art.title;
  el.credit.textContent = art.credit;
  el.prompt.textContent = art.question;
  el.credit.hidden = el.choices.hidden = el.next.hidden = false;
  el.source.href = source(art);
  el.source.hidden = false;
  art.choices.forEach((choice, i) => {
    const button = document.createElement("button");
    const number = document.createElement("b");
    number.textContent = i + 1;
    button.className = "choice";
    button.type = "button";
    button.append(number, document.createTextNode(choice));
    button.addEventListener("click", () => choose(i));
    el.choices.append(button);
  });
  const image = new Image();
  let fallback = false;
  image.onload = () => {
    if (art !== selected || round !== token || !mode) return;
    picture = image;
    revealed = performance.now();
    el.original.src = image.src;
    el.original.alt = art.title;
    el.view.innerHTML = "看原畫 <kbd>E</kbd>";
    el.view.hidden = false;
    uncover = setTimeout(
      () => {
        if (!view && mode && round === token) toggle();
      },
      motion ? 1350 : 0,
    );
  };
  image.onerror = () => {
    if (!fallback) {
      fallback = true;
      image.src = "./assets/thumb/" + selected.id + ".webp";
    } else if (round === token) status("原畫載入失敗，你可以跳到下一輪。");
  };
  image.src = "./assets/" + art.id + ".webp";
  el.handAnswer.hidden = mode !== "camera";
  status(mode === "camera" ? "用手勢選答案，或點選選項。" : "點選答案，或按 1–3 作答。");
}

function choose(i) {
  if (!mode || !art || answer !== null || !challenge.canPlay()) return;
  answerHold.reset();
  const buttons = [...el.choices.children];
  buttons.forEach((b) => b.removeAttribute("data-aim"));
  if (i !== art.answer) {
    audio.play("reveal");
    for (const button of buttons) button.classList.remove("bad");
    buttons[i].classList.add("bad");
    el.feedback.textContent = "提示　" + art.hint;
    el.feedback.hidden = false;
    status("你可以再試一次，或進入下一輪。");
    return;
  }

  answer = i;
  gallery.collect([art.id]);
  el.handAnswer.hidden = true;
  audio.play("correct");
  buttons.forEach((button, index) => {
    button.disabled = true;
    button.classList.remove("bad");
    if (index === i) button.classList.add("good");
  });
  const earned = challenge.score(art, i);
  const result = earned ? "答對了，加一分！" : challenge.kind ? "答對了。這幅作品已得過分。" : "答對了！";
  el.feedback.textContent = result + "\n" + art.note;
  el.feedback.hidden = false;
  status("按空白鍵或點選「下一輪」。");
  if (challenge.kind) {
    const end = performance.now() + 3000;
    el.auto.hidden = false;
    const countdown = () => {
      const left = Math.ceil((end - performance.now()) / 1000);
      if (left <= 0) return next();
      const text = left + " 秒後自動換題";
      if (el.autoText.textContent !== text) el.autoText.textContent = text;
    };
    countdown();
    advance = setInterval(countdown, 140);
    status("答對了！準備換個姿勢。");
  }
}

function toggle() {
  if (!picture) return;
  clearTimeout(uncover);
  view = !view;
  el.original.hidden = !view;
  canvas.hidden = view && mode !== "camera";
  canvas.classList.toggle("inset", view && mode === "camera");
  el.enlarge.hidden = !view;
  el.view.innerHTML = view ? "回到動作 <kbd>E</kbd>" : "看原畫 <kbd>E</kbd>";
  answerHold.reset();
}

function line(a, b, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(...a);
  ctx.lineTo(...b);
  ctx.stroke();
}

function cameraFrame(now) {
  if (video.readyState < 2) return pose;
  el.gallery.toggleAttribute("data-portrait", video.videoHeight > video.videoWidth);
  const scale = Math.min(canvas.width / video.videoWidth, canvas.height / video.videoHeight);
  const w = video.videoWidth * scale,
    h = video.videoHeight * scale;
  const x = (canvas.width - w) / 2,
    y = (canvas.height - h) / 2;
  ctx.save();
  ctx.translate(canvas.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, x, y, w, h);
  ctx.restore();
  if (art && view && !challenge.room) return pose;
  const interval = art ? 125 : 42;
  if (!tracker || video.currentTime === lastVideo || now - lastInference < interval) return pose;
  timestamp = Math.max(timestamp + 1, now);
  lastVideo = video.currentTime;
  lastInference = now;
  const result = tracker.detectForVideo(video, timestamp);
  const landmarks = result.landmarks[0];
  const found = landmarks && points.map((i) => landmarks[i]);
  const hidden = (p) => p.visibility < 0.4 || p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1;
  missing =
    !found || found.slice(0, 3).some(hidden)
      ? "請面向鏡頭，讓臉和雙肩入鏡。"
      : found.slice(5).some(hidden)
        ? "看不到手腕，試著退後一步或抬高手。"
        : found.slice(3, 5).some(hidden)
          ? "請把兩邊手肘移進畫面。"
          : "";
  if (missing) return null;
  return found.map((p, i) => {
    const fresh = [x + (1 - p.x) * w, y + p.y * h];
    return pose ? fresh.map((v, j) => 0.45 * v + 0.55 * pose[i][j]) : fresh;
  });
}

function readAnswerHand(now) {
  let label = "在鏡頭前用一隻手比 1、2 或 3。";
  let progress = 0;
  if (handFailed) label = "手勢辨識暫時無法使用。你可以點選答案或按 1、2、3。";
  else if (!handTracker) label = "正在載入手勢辨識……";
  else if (video.readyState >= 2 && video.currentTime !== lastHandFrame && now - lastHandAt >= 72) {
    lastHandFrame = video.currentTime;
    lastHandAt = now;
    try {
      const { landmarks, worldLandmarks } = handTracker.detectForVideo(video, now);
      const numbers = landmarks.map((_, i) => handNumber(worldLandmarks[i])).filter((n) => n !== null);
      const {
        number,
        progress: held,
        submit,
      } = answerHold.update(numbers.length === 1 ? numbers[0] : null, now);
      [...el.choices.children].forEach((b, i) => b.toggleAttribute("data-aim", number === i + 1));
      progress = held;
      if (number) label = "已辨識 " + number + "，請保持一下。";
      else if (!answerHold.armed) label = "先放下手或握拳，再比出選項的數字。";
      if (submit) {
        choose(number - 1);
        if (answer === null) {
          label = "先放下手或握拳，再比另一個數字。";
          progress = 0;
        }
      }
    } catch {
      handTracker?.close();
      handTracker = null;
      handFailed = true;
      label = "手勢辨識暫時無法使用。你可以點選答案或按 1、2、3。";
    }
  } else if (handTracker) return;
  if (el.handLabel.textContent !== label) el.handLabel.textContent = label;
  el.handMeter.value = progress;
}

let backdrop;
function demoFrame(now) {
  backdrop ||= studio(canvas);
  ctx.drawImage(backdrop, 0, 0);
  if (mode === "manual") return challenge.puzzle.manualPose();
  const sample = challenge.cooperative ? challenge.puzzle.nextDemo() : works[demoIndex];
  return demoPose(sample, now - started, canvas);
}

function relief(now) {
  if (!pose || !picture) return;
  const age = motion ? now - revealed : 1500;
  const opacity = ease(age / 800);
  const lift = ease((age - 220) / 820);
  const mirrored = round.match.mirrored;
  const xy = mirrored ? mirroredPoints(art.xy) : art.xy;
  const w = picture.naturalWidth,
    h = picture.naturalHeight;
  const [a, b] = xy.slice(1, 3).map(([x, y]) => [x * w, y * h]);
  const [left, right] = pose.slice(1, 3);
  const scale = Math.min(
    3,
    Math.hypot(right[0] - left[0], right[1] - left[1]) / Math.hypot(b[0] - a[0], b[1] - a[1]),
  );
  const rotation = Math.atan2(right[1] - left[1], right[0] - left[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]);
  ctx.save();
  ctx.translate(...left);
  ctx.rotate(rotation);
  ctx.scale(scale, scale);
  ctx.translate(-a[0], -a[1]);
  const drawPicture = () => {
    ctx.save();
    if (mirrored) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(picture, 0, 0);
    ctx.restore();
  };
  ctx.globalAlpha = 0.52 * opacity;
  drawPicture();

  const path = new Path2D();
  const head = xy[0],
    mid = [(xy[1][0] + xy[2][0]) / 2, (xy[1][1] + xy[2][1]) / 2];
  const span = Math.max(0.09, Math.abs(xy[2][0] - xy[1][0]));
  path.ellipse(head[0] * w, (head[1] - 0.015) * h, span * 0.37 * w, span * 0.53 * w, 0, 0, Math.PI * 2);
  path.ellipse(mid[0] * w, (mid[1] + span * 0.43) * h, span * 0.67 * w, span * 0.81 * h, 0, 0, Math.PI * 2);
  ctx.translate((6 * lift) / scale, (-16 * lift) / scale);
  ctx.globalAlpha = 0.35 * lift;
  ctx.shadowColor = "#080e0b";
  ctx.shadowBlur = 19;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = "#151b16";
  ctx.fill(path);
  ctx.shadowColor = "transparent";
  ctx.globalAlpha = 0.72 * lift;
  ctx.clip(path);
  drawPicture();
  ctx.restore();
}

function draw(now) {
  if (now - lastDraw < (mode === "camera" ? 22 : 30)) {
    frameId = requestAnimationFrame(draw);
    return;
  }
  lastDraw = now;
  const playing = challenge.canPlay();
  if ((mode === "demo" && view) || challenge.phase === "memory") {
    frameId = requestAnimationFrame(draw);
    return;
  }
  if (!mode) return;

  ctx.fillStyle = "#211f19";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  try {
    pose = mode === "camera" ? cameraFrame(now) : view ? pose : demoFrame(now);
  } catch {
    tracker?.close();
    tracker = null;
    trackerPromise = null;
    if (challenge.kind && challenge.ready) challenge.finish("姿勢辨識中斷，保留目前分數。");
    else {
      entry();
      el.entryStatus.textContent = "姿勢辨識中斷。請重開鏡頭或試玩示範。";
    }
    return;
  }
  challenge.update(mode === "manual" && !challenge.puzzle.adjusted ? null : pose, art);
  if (!art && playing && (mode === "demo" || tracker)) {
    const picking = mode !== "demo" || now - started >= 850;
    const progress =
      picking && (mode !== "camera" || now === lastInference) ? round.update(pose, now, works) : el.meter.value;
    el.meter.value = progress;
    const step = progress ? "保持姿勢 " + progress.toFixed(1) + "／1.0 秒" : "姿勢配對";
    if (el.step.textContent !== step) el.step.textContent = step;
    if (round.match && mode === "camera" && challenge.track.has(round.match.art.id)) {
      const old = round.match.art;
      round = new Round(pose);
      el.title.textContent = "換個動作試試";
      el.prompt.textContent = "《" + old.title + "》已經得分。改變手腕的高度或手肘彎曲的方向，再停住一秒。";
      el.meter.value = 0;
    } else if (round.match) reveal(round.match);
    else if (!pose) status(missing || "讓臉、雙肩、手肘和手腕都入鏡。");
    else if (progress > 0) status("保持現在的姿勢，正在比對 20 幅作品。");
    else if (mode === "camera") status("做一個動作，再停住約一秒。");
  }
  if (art && playing && mode === "camera" && answer === null && !el.museum.open) readAnswerHand(now);
  if (challenge.cooperative && challenge.phase === "running") {
    challenge.puzzle.draw(pose, now);
    if (mode === "manual") status("拖曳金色的手肘和手腕，或調整滑桿。");
    else if (mode === "demo") status("正在示範《" + challenge.puzzle.nextDemo().title + "》。");
    else if (pose) status("請用畫面" + challenge.puzzle.side + "側的手臂拼畫。");
    else status(missing || "讓臉、雙肩、手肘和手腕都入鏡。");
  }
  if (!view) {
    relief(now);
    if (pose) {
      trail.push(pose.slice(5));
      if (trail.length > 13) trail.shift();
      if (motion)
        for (let i = 1; i < trail.length; i++) {
          for (let j = 0; j < 2; j++) line(trail[i - 1][j], trail[i][j], "rgba(232,189,105," + i / 21 + ")", 3);
        }
      const ownSide = challenge.cooperative ? (challenge.room.host ? 0 : 1) : null;
      if (mode !== "camera" && !art) {
        model(ctx, pose, ownSide, "#ffcf79", mode === "manual");
      } else {
        for (const [a, b] of bones) {
          const armSide = b >= 3 ? (b - 3) % 2 : null;
          const highlighted = ownSide !== null && ownSide === armSide;
          const color = highlighted ? "#e4cb91" : ownSide !== null ? "#bac8b480" : "#b7dba6";
          line(pose[a], pose[b], color, highlighted ? 5 : 2.5);
        }
        ctx.fillStyle = "#ecf6de";
        for (const p of pose) {
          ctx.beginPath();
          ctx.arc(...p, 4.4, 0, 2 * Math.PI);
          ctx.fill();
        }
      }
    } else trail.length = 0;
  }
  frameId = requestAnimationFrame(draw);
}

el.camera.addEventListener("click", startCamera);
el.stay.onclick = () => {
  stopAdvance();
  status("已暫停自動換題，挑戰仍在計時。");
};
el.enlarge.onclick = () => {
  stopAdvance();
  answerHold.reset();
  if (art) gallery.show(art);
};
function simulate(kind) {
  setup(kind);
  demoIndex = 0;
  status(kind === "manual" ? "開始後可拖曳金色關節。" : "正在演出示範姿勢。");
  challenge.prepare();
  frameId = requestAnimationFrame(draw);
}
el.demo.onclick = () => simulate("demo");
el.handsOn.onclick = () => simulate("manual");
el.stop.addEventListener("click", () => {
  const startButton = mode === "demo" ? el.demo : el.camera;
  if (challenge.kind) {
    challenge.clear();
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  }
  entry();
  startButton.focus({ preventScroll: true });
});
el.view.addEventListener("click", toggle);
el.next.addEventListener("click", next);
window.addEventListener("pagehide", () => {
  challenge.clear();
  entry();
});
document.addEventListener("keydown", (event) => {
  if (!mode || el.museum.open || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
  const key = event.key.toLowerCase();
  if ("123".includes(key) && key.length === 1) choose(Number(key) - 1);
  else if (key === "e") toggle();
  else if (
    key === " " &&
    art &&
    (event.target.tagName !== "BUTTON" || event.target === el.demo || event.target === el.camera)
  ) {
    event.preventDefault();
    next();
  } else if (key === "escape" && view) toggle();
});
