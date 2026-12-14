#!/usr/bin/env node
// Smart LOCAL Render companion worker. Rendering and MP4 encoding happen on this machine.
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { encodeFrames, verifyMp4 } from './video.mjs';

const require = createRequire(import.meta.url);
const { createRenderer } = require('./renderer.cjs');
const here = path.dirname(fileURLToPath(import.meta.url));
const server = (process.env.LOCAL_RENDER_SERVER || '').replace(/\/$/, '');
const token = process.env.LOCAL_RENDER_TOKEN || '';
const outputDir = path.resolve(process.env.LOCAL_RENDER_OUTPUT || path.join(os.homedir(), 'Movies', 'ClaudeAnimation'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
if (!server || !token) {
  console.error('Укажите LOCAL_RENDER_SERVER и LOCAL_RENDER_TOKEN.'); process.exit(2);
}
fs.mkdirSync(outputDir, { recursive: true });

function liveSettings(requested) {
  const free = os.freemem();
  const total = os.totalmem();
  const reserve = Math.floor(free * 0.55);
  let width = requested.width, fps = requested.fps;
  if (reserve < 700 * 1024 ** 2) { width = Math.min(width, 480); fps = Math.min(fps, 20); }
  else if (reserve < 1300 * 1024 ** 2) { width = Math.min(width, 720); fps = Math.min(fps, 24); }
  const height = Math.round(width * 16 / 9);
  return { width, height, fps, quality: requested.quality, maxWorkingSetMb: Math.floor(reserve / 1024 ** 2), memoryTotalMb: Math.floor(total / 1024 ** 2), memoryFreeMb: Math.floor(free / 1024 ** 2) };
}
async function report(id, data) {
  const r = await fetch(`${server}/api/local/jobs/${id}/status`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(data) });
  if (!r.ok) throw new Error(`Status API: HTTP ${r.status}`);
  return r.json();
}
async function render(task) {
  const { job, storyboard } = task;
  const id = job.id;
  let settings = liveSettings(task.settings);
  const freeBytes = fs.statfsSync(outputDir).bavail * fs.statfsSync(outputDir).bsize;
  const estimate = settings.width * settings.height * 4 * 3 + storyboard.scenes.reduce((n, s) => n + (s.duration || 4), 0) * settings.fps * 18000;
  if (freeBytes < estimate * 1.25) throw new Error(`Недостаточно места: свободно ${Math.floor(freeBytes/1048576)} MB, оценка требуется ${Math.ceil(estimate*1.25/1048576)} MB.`);
  const out = path.join(outputDir, `${id}.mp4`);
  await report(id, { status: 'rendering_local', progress: 0, device: { hostname: os.hostname(), platform: os.platform(), release: os.release(), arch: os.arch(), cpu: os.cpus()[0]?.model, memoryFreeMb: settings.memoryFreeMb }, settings });
  const { createCanvas, GlobalFonts } = await import('@napi-rs/canvas');
  const font = path.join(here, 'DejaVuSans-Bold.ttf');
  if (fs.existsSync(font)) GlobalFonts.registerFromPath(font, 'VidFont');
  const R = createRenderer({ createCanvas: (w,h) => createCanvas(w,h), font: "'VidFont','DejaVu Sans',sans-serif" });
  const total = R.setData(storyboard);
  const scale = settings.width / R.W;
  const canvas = createCanvas(settings.width, settings.height);
  const ctx = canvas.getContext('2d');
  const frames = Math.round(total * settings.fps);
  await report(id, { status: 'rendering_local', progress: 0.01, settings });
  await encodeFrames({ width: settings.width, height: settings.height, fps: settings.fps, frames,
    ffmpegPath: (await import('ffmpeg-static')).default, out,
    drawFrame: async i => { R.draw(ctx, Math.min(i / settings.fps, total - 0.001), scale); if (i % 6 === 0) await new Promise(r => setImmediate(r)); return canvas.data(); },
    onProgress: p => { if (Math.round(p * 100) % 2 === 0) void report(id, { status: 'rendering_local', progress: p, settings }); }
  });
  await report(id, { status: 'verifying_local', progress: 0.99 });
  const verification = await verifyMp4(out, { width: settings.width, height: settings.height, fps: settings.fps, duration: total });
  await report(id, { status: 'done_local', progress: 1, outputPath: out, settings, verification });
  console.log(`Готово: ${out}`);
}
console.log(`Smart LOCAL companion запущен. Результаты: ${outputDir}`);
for (;;) {
  try {
    const response = await fetch(`${server}/api/local/next`, { headers: { authorization: `Bearer ${token}` } });
    if (response.status === 200) { const task = await response.json(); try { await render(task); } catch (e) { console.error(e); await report(task.job.id, { status: 'error_local', error: String(e.message || e) }).catch(()=>{}); } }
    else if (response.status !== 204) console.error(`Сервер ответил HTTP ${response.status}`);
  } catch (e) { console.error('Соединение с MCP-сервером:', e.message); }
  await sleep(2500);
}
