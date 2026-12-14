function createRenderer(env) {
const W = 540, H = 960;
const OL = '#1c1b33';
const FONT = env.font;
let c = null, K = 1, data = null, bgCache = {}, total = 0;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const easeOut = (x) => 1 - Math.pow(1 - clamp(x), 3);
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function line(x1, y1, x2, y2, w, col, ol = 3) {
  c.lineCap = 'round';
  c.strokeStyle = OL; c.lineWidth = w + ol * 2;
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
  c.strokeStyle = col; c.lineWidth = w;
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
}
function fillStroke(fill, lw = 3) {
  c.fillStyle = fill; c.fill();
  c.lineWidth = lw; c.strokeStyle = OL; c.lineJoin = 'round'; c.stroke();
}
function rrect(x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function circle(x, y, r, fill, lw = 3) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); fillStroke(fill, lw); }

/* ---------- background ---------- */
function drawBgOn(type) {
  const o = env.createCanvas(W * 2, H * 2);
  const g = o.getContext("2d"); g.scale(2, 2);
  drawBgImpl(g, type);
  return o;
}
function drawBgImpl(g, type) {
  const night = type === 'night', sunset = type === 'sunset';
  const sky = g.createLinearGradient(0, 0, 0, 600);
  if (night) { sky.addColorStop(0, '#171d4a'); sky.addColorStop(1, '#3d4c8f'); }
  else if (sunset) { sky.addColorStop(0, '#ff8a5c'); sky.addColorStop(1, '#ffd9a0'); }
  else { sky.addColorStop(0, '#3f96e8'); sky.addColorStop(1, '#c4e6ff'); }
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  if (night) { g.fillStyle = '#fff'; const r0 = rng(7); for (let i = 0; i < 40; i++) { g.globalAlpha = .4 + r0() * .6; g.fillRect(r0() * W, r0() * 300, 2, 2); } g.globalAlpha = 1; g.fillStyle = '#fff6c9'; g.beginPath(); g.arc(440, 250, 26, 0, 7); g.fill(); }
  else {
    g.fillStyle = 'rgba(255,255,255,.9)';
    [[90, 260, 1], [380, 300, .8], [250, 220, .6]].forEach(([x, y, s]) => {
      g.beginPath(); g.ellipse(x, y, 60 * s, 20 * s, 0, 0, 7); g.ellipse(x + 38 * s, y - 12 * s, 40 * s, 22 * s, 0, 0, 7); g.ellipse(x - 34 * s, y - 8 * s, 34 * s, 18 * s, 0, 0, 7); g.fill();
    });
  }
  const pal = ['#e0735b', '#f0b24a', '#9b7fd0', '#5fb98a', '#6aa8d8'];
  const r = rng(11), blds = [];
  let x = -20, i = 0;
  while (x < W + 10) { const w = 92 + Math.floor(r() * 36), h = 200 + Math.floor(r() * 140); blds.push({ x, w, h, col: pal[i % pal.length], i }); x += w + 4; i++; }
  const base = 560;
  const ol = (fn, fill, lw = 3) => { g.beginPath(); fn(); g.fillStyle = fill; g.fill(); g.lineWidth = lw; g.strokeStyle = OL; g.lineJoin = 'round'; g.stroke(); };
  blds.forEach((b) => {
    ol(() => g.rect(b.x, base - b.h, b.w, b.h), b.col);
    ol(() => g.rect(b.x - 4, base - b.h - 8, b.w + 8, 10), '#2b2a4a', 3);
    if (b.i === 1 || b.i === 4) {
      const tx = b.x + b.w / 2;
      ol(() => { g.moveTo(tx - 16, base - b.h - 8); g.lineTo(tx - 12, base - b.h - 34); g.lineTo(tx + 12, base - b.h - 34); g.lineTo(tx + 16, base - b.h - 8); }, '#7a4b2a', 3);
      ol(() => g.rect(tx - 20, base - b.h - 72, 40, 40), '#9a6034', 3);
    }
  });
  if (night) { g.fillStyle = 'rgba(14,18,52,.5)'; g.fillRect(0, 0, W, base); }
  blds.forEach((b) => {
    const cols = b.w > 110 ? 3 : 2, ww = 18, gap = 12, hh = 26;
    const sx = b.x + (b.w - (cols * ww + (cols - 1) * gap)) / 2;
    for (let ry = 0; ry < Math.floor((b.h - 30) / 46); ry++) for (let cx = 0; cx < cols; cx++) {
      const lit = night ? r() < .75 : r() < .45;
      g.beginPath(); g.rect(sx + cx * (ww + gap), base - b.h + 22 + ry * 46, ww, hh);
      g.fillStyle = lit ? '#ffe27a' : (night ? '#2a3260' : '#4a5a9a'); g.fill(); g.lineWidth = 2.5; g.strokeStyle = OL; g.stroke();
    }
  });
  const signs = (data && data.signs) || ['КОФЕ', 'КНИГИ', 'ПЕКАРНЯ'];
  const sw = W / 3;
  signs.slice(0, 3).forEach((s, k) => {
    const sx = k * sw;
    ol(() => g.rect(sx + 4, base, sw - 8, 100), night ? '#4b4668' : '#f2eadb');
    ol(() => g.rect(sx + 18, base + 38, sw - 36, 58), night ? '#ffe8a0' : '#bfe6ff');
    for (let q = 0; q < 6; q++) { g.beginPath(); g.rect(sx + 4 + q * ((sw - 8) / 6), base, (sw - 8) / 6, 30); g.fillStyle = q % 2 ? '#fff' : ['#e4405f', '#3f7be0', '#f0b24a'][k % 3]; g.fill(); g.lineWidth = 2.5; g.strokeStyle = OL; g.stroke(); }
    ol(() => { g.roundRect ? g.roundRect(sx + 30, base - 34, sw - 60, 30, 8) : g.rect(sx + 30, base - 34, sw - 60, 30); }, '#1c1b33', 3);
    g.fillStyle = '#fff'; g.font = `900 15px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, sx + sw / 2, base - 19);
  });
  ol(() => g.rect(-5, 660, W + 10, 140), night ? '#58567a' : '#cfcde2');
  g.strokeStyle = 'rgba(28,27,51,.35)'; g.lineWidth = 2;
  for (let k = 0; k < 9; k++) { g.beginPath(); g.moveTo(k * 70, 660); g.lineTo(k * 70 - 20, 800); g.stroke(); }
  g.fillStyle = night ? '#2f2e4a' : '#464660'; g.fillRect(0, 800, W, H - 800);
  g.fillStyle = OL; g.fillRect(0, 798, W, 4);
  g.fillStyle = '#fff'; for (let k = 0; k < 6; k++) g.fillRect(k * 100 + 10, 880, 56, 8);
  if (night) { g.fillStyle = 'rgba(14,18,52,.3)'; g.fillRect(0, 560, W, H - 560); }
}
function bg(type) { type = type || 'day'; if (!bgCache[type]) bgCache[type] = drawBgOn(type); return bgCache[type]; }

/* ---------- props & people ---------- */
function car(cx, bottom, u, col = '#ef7d33') {
  c.save(); c.translate(cx, bottom);
  c.beginPath(); c.moveTo(-46 * u, -6 * u); c.lineTo(-46 * u, -16 * u); c.lineTo(-30 * u, -20 * u); c.lineTo(-18 * u, -33 * u); c.lineTo(18 * u, -33 * u); c.lineTo(32 * u, -20 * u); c.lineTo(46 * u, -16 * u); c.lineTo(46 * u, -6 * u); c.closePath(); fillStroke(col, 3);
  c.beginPath(); c.moveTo(-15 * u, -20 * u); c.lineTo(-8 * u, -30 * u); c.lineTo(-1 * u, -30 * u); c.lineTo(-1 * u, -20 * u); c.closePath(); fillStroke('#bfe6ff', 2.5);
  c.beginPath(); c.moveTo(3 * u, -20 * u); c.lineTo(3 * u, -30 * u); c.lineTo(14 * u, -30 * u); c.lineTo(24 * u, -20 * u); c.closePath(); fillStroke('#bfe6ff', 2.5);
  circle(-28 * u, -6 * u, 9 * u, '#2b2a4a'); circle(-28 * u, -6 * u, 3.5 * u, '#cfcde2', 2);
  circle(28 * u, -6 * u, 9 * u, '#2b2a4a'); circle(28 * u, -6 * u, 3.5 * u, '#cfcde2', 2);
  c.restore();
}
const SHIRTS = ['#2fb36f', '#8a5cd6', '#f5b82e', '#3b8be0', '#e4405f'];
const SKINS = ['#d9a073', '#f2c29b', '#8a5a3c', '#e6b48a', '#a56b46'];
const HAIRS = ['#2a1d17', '#d88a3a', '#1c1b33', '#8a8a96', '#6b3d22'];

function person(a, i, t) {
  const hero = a.kind === 'hero';
  const h = (hero ? 340 : 240) * (a.scale || 1), u = h / 100;
  let x = (a.x ?? 50) / 100 * W, y = (a.y ?? (hero ? 84 : 82)) / 100 * H;
  if (a.enter) {
    const p = easeOut(t / 0.7);
    if (a.enter === 'left') x -= (1 - p) * W * 0.7;
    if (a.enter === 'right') x += (1 - p) * W * 0.7;
    if (a.enter === 'top') y -= (1 - p) * H * 0.6;
  }
  const pose = a.pose || 'idle', mood = a.mood || 'happy';
  const shirt = a.color || (hero ? '#2f5fd8' : SHIRTS[i % SHIRTS.length]);
  const pants = a.pants || (hero ? '#2a3f9c' : '#26324a');
  const skin = a.skin || (hero ? '#f2c29b' : SKINS[i % SKINS.length]), hair = a.hair || (hero ? '#3b2a22' : HAIRS[i % HAIRS.length]);
  const bob = (pose === 'cheer' || a.bob) ? Math.sin(t * 8 + i) * 1.4 * u : Math.sin(t * 2 + i) * 0.5 * u;
  const lift = a.fly ? -(30 + Math.sin(t * 3 + i) * 6) * u : 0;
  c.save(); c.translate(x, y + lift);
  if (a.flip) c.scale(-1, 1);
  c.beginPath(); c.ellipse(0, -lift, 18 * u, 3 * u, 0, 0, 7); c.fillStyle = 'rgba(0,0,0,.18)'; c.fill();
  c.translate(0, bob * 0.5);
  if (hero || a.cape) {
    const sw = Math.sin(t * 4 + i) * 5 * u, capeCol = a.capeColor || (hero ? '#d8222f' : ['#2fb36f', '#f5b82e', '#8a5cd6', '#3b8be0'][i % 4]);
    c.beginPath(); c.moveTo(-12 * u, -73 * u); c.lineTo(12 * u, -73 * u); c.lineTo(26 * u + sw, -12 * u); c.lineTo(8 * u + sw, -6 * u); c.lineTo(-18 * u + sw, -12 * u); c.closePath(); fillStroke(capeCol, 3);
  }
  const L = Math.sin(t * 8 + i * 2) * 1.5 * u;
  line(-6 * u, -45 * u, -8 * u, -3 * u, 9 * u, pants); line(6 * u, -45 * u, 8 * u, -3 * u, 9 * u, pants);
  c.beginPath(); c.ellipse(-9 * u, -1 * u, 8 * u, 4 * u, 0, 0, 7); fillStroke(hero ? '#c8283a' : '#2b2a4a', 3);
  c.beginPath(); c.ellipse(9 * u, -1 * u, 8 * u, 4 * u, 0, 0, 7); fillStroke(hero ? '#c8283a' : '#2b2a4a', 3);
  rrect(-13 * u, -74 * u, 26 * u, 32 * u, 6 * u); fillStroke(shirt, 3);
  if (hero) {
    c.beginPath(); c.rect(-13 * u, -47 * u, 26 * u, 5 * u); fillStroke('#ffc928', 2.5);
    c.beginPath(); c.moveTo(-9 * u, -70 * u); c.lineTo(9 * u, -70 * u); c.lineTo(9 * u, -62 * u); c.lineTo(0, -53 * u); c.lineTo(-9 * u, -62 * u); c.closePath(); fillStroke('#ffc928', 2.5);
    c.fillStyle = '#d8222f'; c.font = `900 ${11 * u}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('M', 0, -62 * u);
  }
  let hl, hr;
  if (pose === 'cheer') { hl = [-23 * u, -100 * u + Math.sin(t * 8) * 3 * u]; hr = [23 * u, -100 * u + Math.sin(t * 8 + 1.5) * 3 * u]; }
  else if (pose === 'shock') { hl = [-20 * u, -62 * u]; hr = [20 * u, -62 * u]; }
  else if (pose === 'lift') { hl = [-21 * u, -106 * u]; hr = [21 * u, -106 * u]; }
  else if (pose === 'point') { hl = [-17 * u, -44 * u]; hr = [34 * u, -72 * u + Math.sin(t * 6) * 2 * u]; }
  else if (pose === 'flex') { hl = [-30 * u, -86 * u]; hr = [30 * u, -86 * u]; }
  else { hl = [-17 * u, -44 * u + L]; hr = [17 * u, -44 * u - L]; }
  line(-12 * u, -70 * u, hl[0], hl[1], 7 * u, shirt); line(12 * u, -70 * u, hr[0], hr[1], 7 * u, shirt);
  circle(hl[0], hl[1], 4.6 * u, skin, 2.5); circle(hr[0], hr[1], 4.6 * u, skin, 2.5);
  if (a.holding === 'car') car(0, -104 * u + Math.sin(t * 8) * 0.6 * u, u * 1.05);
  c.beginPath(); c.arc(0, -87 * u, 11.5 * u, 0, 7); fillStroke(skin, 3);
  c.beginPath(); c.arc(0, -89 * u, 12.6 * u, Math.PI, 0); c.closePath(); fillStroke(hair, 3);
  circle(6 * u, -101 * u, 5.5 * u, hair, 3);
  const eye = (ex) => { circle(ex, -88 * u, 3.4 * u, '#fff', 2); circle(ex + 0.5 * u, -88 * u, 1.5 * u, OL, 1); };
  if (mood === 'joy') { c.strokeStyle = OL; c.lineWidth = 2.5; c.lineCap = 'round';[-4.8, 4.8].forEach((ex) => { c.beginPath(); c.arc(ex * u, -87 * u, 2.8 * u, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }); }
  else { eye(-4.8 * u); eye(4.8 * u); }
  c.strokeStyle = OL; c.lineWidth = 2.5; c.lineCap = 'round';
  if (mood === 'shock') { c.beginPath(); c.ellipse(0, -80 * u, 2.6 * u, 3.6 * u, 0, 0, 7); c.fillStyle = '#7a1f2b'; c.fill(); c.stroke(); }
  else if (mood === 'sad') { c.beginPath(); c.arc(0, -77 * u, 4 * u, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); }
  else if (mood === 'angry') { c.beginPath(); c.moveTo(-8 * u, -94 * u); c.lineTo(-2 * u, -91 * u); c.moveTo(8 * u, -94 * u); c.lineTo(2 * u, -91 * u); c.stroke(); c.beginPath(); c.moveTo(-3 * u, -79 * u); c.lineTo(3 * u, -79 * u); c.stroke(); }
  else { c.beginPath(); c.arc(0, -83 * u, 4.5 * u, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); }
  c.restore();
}

function drawActor(a, i, t) {
  if (a.kind === 'car') { const x = (a.x ?? 50) / 100 * W, y = (a.y ?? 82) / 100 * H; car(x, y, (a.scale || 1) * 3.2, a.color); }
  else person(a, i, t);
}

/* ---------- overlays ---------- */
function fitText(txt, size, maxW, weight = 900) {
  let s = size; c.font = `${weight} ${s}px ${FONT}`;
  while (c.measureText(txt).width > maxW && s > 14) { s -= 1; c.font = `${weight} ${s}px ${FONT}`; }
  return s;
}
function outlined(txt, x, y, fill, lw) { c.lineJoin = 'round'; c.strokeStyle = OL; c.lineWidth = lw; c.strokeText(txt, x, y); c.fillStyle = fill; c.fillText(txt, x, y); }
function headline(s, t) {
  c.textAlign = 'center'; c.textBaseline = 'middle';
  if (s.headline) {
    const pop = 1 + (1 - easeOut(t / 0.35)) * 0.35, a = clamp(t / 0.2);
    c.save(); c.globalAlpha = a; c.translate(W / 2, 78); c.scale(pop, pop);
    fitText(s.headline.toUpperCase(), 50, W - 50); outlined(s.headline.toUpperCase(), 0, 0, '#ffc928', 9); c.restore();
  }
  if (s.subtitle) { c.save(); c.globalAlpha = clamp((t - 0.15) / 0.25); fitText(s.subtitle, 25, W - 60, 800); outlined(s.subtitle, W / 2, 128, '#fff', 7); c.restore(); }
}
function meter(s, t, dur) {
  if (!s.meter) return;
  const m = s.meter, v = Math.round((m.from ?? 100) + ((m.to ?? m.from ?? 100) - (m.from ?? 100)) * clamp(t / dur));
  c.save(); rrect(28, 152, W - 56, 38, 14); c.fillStyle = '#1c1b33'; c.fill();
  c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = `800 13px ${FONT}`; c.fillText(m.label || '', 44, 164);
  c.textAlign = 'right'; c.fillText(v + '%', W - 44, 164);
  rrect(44, 175, W - 88, 8, 4); c.fillStyle = '#3a3960'; c.fill();
  rrect(44, 175, Math.max(8, (W - 88) * v / 100), 8, 4); c.fillStyle = '#3ddc97'; c.fill();
  c.restore();
}
function caption(s, t) {
  if (!s.caption) return;
  const pop = 0.8 + 0.2 * easeOut((t - 0.3) / 0.3);
  c.save(); c.globalAlpha = clamp((t - 0.3) / 0.2); c.translate(W / 2, H - 70); c.scale(pop, pop);
  const sz = fitText(s.caption.toUpperCase(), 32, W - 110), w = c.measureText(s.caption.toUpperCase()).width + 44;
  rrect(-w / 2, -30, w, 60, 30); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 4; c.strokeStyle = OL; c.stroke();
  c.fillStyle = OL; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s.caption.toUpperCase(), 0, 2); c.restore();
}
function confetti(t) {
  const r = rng(5), cols = ['#ffc928', '#e4405f', '#3f7be0', '#3ddc97', '#fff', '#8a5cd6'];
  for (let i = 0; i < 70; i++) {
    const x0 = r() * W, sp = 90 + r() * 140, ph = r() * H, rot = r() * 6, sz = 5 + r() * 6, col = cols[i % cols.length], sw = r() * 2;
    const y = ((ph + t * sp) % (H + 40)) - 20, x = x0 + Math.sin(t * 2 + sw * 5) * 14;
    c.save(); c.translate(x, y); c.rotate(rot + t * 4); c.fillStyle = col; c.fillRect(-sz / 2, -sz / 4, sz, sz / 2); c.restore();
  }
}
function rays(t) {
  c.save(); c.translate(W / 2, 560); c.rotate(t * 0.15); c.fillStyle = 'rgba(255,255,255,.22)';
  for (let i = 0; i < 12; i++) { c.rotate(Math.PI / 6); c.beginPath(); c.moveTo(0, 0); c.lineTo(-40, -900); c.lineTo(40, -900); c.closePath(); c.fill(); }
  c.restore();
}

/* ---------- timeline ---------- */
function frame(T) {
  if (!data) return;
  let acc = 0, s = data.scenes[data.scenes.length - 1], t = 0, dur = s.duration || 4;
  for (const sc of data.scenes) { const d = sc.duration || 4; if (T < acc + d) { s = sc; t = T - acc; dur = d; break; } acc += d; t = d; dur = d; }
  c.setTransform(K, 0, 0, K, 0, 0);
  c.drawImage(bg(s.background), 0, 0, W, H);
  if (s.rays) rays(t);
  const acts = (s.actors || []).map((a, i) => ({ a, i })).sort((p, q) => ((p.a.y ?? 82) - (q.a.y ?? 82)) || (p.i - q.i));
  acts.forEach(({ a, i }) => drawActor(a, i, t));
  if (s.confetti) confetti(t);
  headline(s, t); meter(s, t, dur); caption(s, t);
  const fade = 1 - clamp(t / 0.25);
  if (fade > 0) { c.fillStyle = `rgba(10,10,25,${fade * 0.8})`; c.fillRect(0, 0, W, H); }
}

function setData(d) {
  data = d; bgCache = {};
  total = d.scenes.reduce((s, x) => s + (x.duration || 4), 0);
  return total;
}
function draw(ctx, T, scale) { c = ctx; K = scale || 1; frame(T); }
return { setData, draw, total: () => total, W, H };
}
if (typeof module !== 'undefined') module.exports = { createRenderer };
