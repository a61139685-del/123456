// A jointed drawing model for demo mode and the partner's anonymous pose.
export function model(c, pose, side, accent, handles = false) {
  const [nose, l, r] = pose;
  const span = Math.hypot(r[0] - l[0], r[1] - l[1]);
  if (span < 1) return;
  const u = Math.min(span, c.canvas.width * 0.21);
  const mid = [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2];
  const theta = Math.atan2(r[1] - l[1], r[0] - l[0]);
  const ink = "#162b25";
  c.save();
  function ball([x, y], r, tone) {
    const fill = c.createRadialGradient(x - r * 0.32, y - r * 0.4, 0, x, y, r);
    fill.addColorStop(0, "#ffffff");
    fill.addColorStop(0.52, tone);
    fill.addColorStop(1, ink);
    c.fillStyle = fill;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  function wood(w, a, b) {
    const fill = c.createLinearGradient(-w, 0, w, 0);
    fill.addColorStop(0, ink);
    fill.addColorStop(0.24, a);
    fill.addColorStop(0.48, b);
    fill.addColorStop(1, ink);
    return fill;
  }
  function limb(a, b, width, tone) {
    c.save();
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    c.translate(...a);
    c.rotate(Math.atan2(a[0] - b[0], b[1] - a[1]));
    c.beginPath();
    c.ellipse(0, d * 0.5, width, d * 0.53, 0, 0, 2 * Math.PI);
    c.fillStyle = wood(width, tone, tone + "cc");
    c.strokeStyle = ink;
    c.lineWidth = 1.7;
    c.fill();
    c.stroke();
    c.restore();
  }
  const base = "#b1b9a7";
  limb(mid, nose, u * 0.11, base);
  c.save();
  c.translate(...mid);
  c.rotate(theta);
  c.scale(u, u);
  c.fillStyle = wood(0.52, "#c0bbaa", "#898e78");
  c.beginPath();
  c.moveTo(-0.47, 0);
  c.quadraticCurveTo(0, -0.24, 0.47, 0);
  c.bezierCurveTo(0.47, 0.35, 0.3, 0.62, 0.31, 0.82);
  c.quadraticCurveTo(0, 0.95, -0.31, 0.82);
  c.bezierCurveTo(-0.3, 0.62, -0.47, 0.35, -0.47, 0);
  c.fill();
  c.strokeStyle = "#ebdebc77";
  c.lineWidth = 0.006;
  c.stroke();
  c.restore();
  c.save();
  c.translate(...nose);
  c.rotate(theta);
  c.scale(0.82, 1);
  ball([0, 0], u * 0.285, "#d5c6a8");
  c.strokeStyle = "#50483766";
  c.lineWidth = u * 0.007;
  c.beginPath();
  c.moveTo(-0.278 * u, 0);
  c.quadraticCurveTo(0, u * 0.06, 0.278 * u, 0);
  c.moveTo(0, -0.28 * u);
  c.lineTo(0, 0.28 * u);
  c.stroke();
  c.restore();
  for (let i = 0; i < 2; i++) {
    const a = pose[1 + i],
      b = pose[3 + i],
      d = pose[5 + i];
    const tone = side === null || i === side ? accent : "#738778";
    limb(a, b, 0.088 * u, tone);
    limb(b, d, 0.075 * u, tone);
    ball(a, 0.096 * u, tone);
    ball(b, 0.075 * u, tone);
    ball(d, 0.095 * u, tone);
    if (handles && i === side) {
      for (const joint of [b, d]) {
        c.beginPath();
        c.arc(...joint, 0.146 * u, 0, Math.PI * 2);
        c.strokeStyle = accent;
        c.lineWidth = 4;
        c.stroke();
      }
    }
  }
  c.restore();
}

export function studio(canvas) {
  const { width: w, height: h } = canvas;
  const sheet = document.createElement("canvas");
  sheet.width = w;
  sheet.height = h;
  const c = sheet.getContext("2d");
  const gradient = c.createRadialGradient(w / 2, h * 0.42, 10, w / 2, h * 0.5, w * 0.55);
  gradient.addColorStop(0, "#445947");
  gradient.addColorStop(1, "#102b24");
  c.fillStyle = gradient;
  c.fillRect(0, 0, w, h);
  c.translate(w / 2, h / 2);
  c.strokeStyle = "#f2d7a210";
  c.lineWidth = 1;
  for (let i = -16; i <= 16; i++) {
    c.beginPath();
    c.moveTo((i * w) / 28, -h / 2);
    c.lineTo((i * w) / 28, h / 2);
    c.moveTo(-w / 2, (i * w) / 28);
    c.lineTo(w / 2, (i * w) / 28);
    c.stroke();
  }
  c.strokeStyle = "#f2d7a244";
  c.lineWidth = w / 1100;
  c.beginPath();
  c.arc(0, 0, h * 0.435, 0, Math.PI * 2);
  c.stroke();
  c.strokeRect(-h * 0.41, -h * 0.41, h * 0.82, h * 0.82);
  for (let i = 0; i < 60; i++) {
    c.rotate(Math.PI / 30);
    c.beginPath();
    c.moveTo(0, h * 0.435);
    c.lineTo(0, h * (i % 5 === 4 ? 0.454 : 0.442));
    c.stroke();
  }
  return sheet;
}
