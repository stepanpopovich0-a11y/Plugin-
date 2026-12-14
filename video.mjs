// Надёжный рендерер: Canvas -> FFmpeg -> проверка -> постоянное хранилище.
// Исходный renderer.cjs и параметры качества v2.3.0 сохранены без изменений.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const { createRenderer } = require("./renderer.cjs");

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(here, "data"));
const OUT_DIR = path.join(DATA_DIR, "videos");
const JOB_DIR = path.join(DATA_DIR, "jobs");
const DEVICE_PROFILE_FILE = path.join(DATA_DIR, "local-device.json");
const MAX_RETRIES = Math.max(0, Number(process.env.RENDER_RETRIES ?? 2));
const RETENTION_DAYS = process.env.VIDEO_RETENTION_DAYS === "0" ? 0 : Number(process.env.VIDEO_RETENTION_DAYS || 0);
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(JOB_DIR, { recursive: true });

export const jobs = new Map();
let queue = [];
let running = false;
let bootstrapped = false;

const jobPath = (id) => path.join(JOB_DIR, `${id}.json`);
const videoPath = (id) => path.join(OUT_DIR, `${id}.mp4`);
const safeError = (e) => String(e?.message || e).slice(0, 2000);
function atomicJson(file, value) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, file);
}
function publicJob(j) {
  return {
    id: j.id, title: j.title, status: j.status, progress: j.progress || 0,
    created: j.created, updated: j.updated, attempts: j.attempts || 0,
    error: j.error || null, totalSeconds: j.totalSeconds, mode: j.mode || "remote",
    local: j.mode === "local" ? { device: j.device || null, settings: j.settings || null, outputPath: j.outputPath || null } : null,
    url: j.mode === "remote" ? `/v/${j.id}.mp4` : null,
    diagnostics: j.diagnostics || [],
  };
}
function persist(j) {
  j.updated = Date.now();
  atomicJson(jobPath(j.id), { ...j, data: j.data });
}
function addDiagnostic(j, level, message, details) {
  j.diagnostics ||= [];
  j.diagnostics.push({ at: new Date().toISOString(), level, message, ...(details ? { details: String(details).slice(0, 1200) } : {}) });
  if (j.diagnostics.length > 100) j.diagnostics.splice(0, j.diagnostics.length - 100);
  persist(j);
}
function bootstrap() {
  if (bootstrapped) return;
  bootstrapped = true;
  for (const name of fs.readdirSync(JOB_DIR)) {
    if (!name.endsWith(".json")) continue;
    try {
      const j = JSON.parse(fs.readFileSync(path.join(JOB_DIR, name), "utf8"));
      if (!j?.id || !j.data) continue;
      if (j.mode === "local" && ["preparing_local", "rendering_local", "verifying_local"].includes(j.status)) {
        j.status = "waiting_for_local_device"; j.localClaimed = false; j.progress = 0;
        j.error = "Локальный исполнитель был прерван; ожидается повторное подключение companion.";
      } else if (j.status === "done" && ((!fs.existsSync(j.file || videoPath(j.id)) && !j.storage?.type) || (fs.existsSync(j.file || videoPath(j.id)) && fs.statSync(j.file || videoPath(j.id)).size === 0))) {
        j.status = "queued"; j.progress = 0; j.error = "Готовый MP4 отсутствует; задание поставлено на повторный рендер.";
      } else if (["rendering", "verifying", "uploading"].includes(j.status)) {
        j.status = "queued"; j.progress = 0; j.error = "Восстановлено после перезапуска; рендер будет повторён.";
      }
      jobs.set(j.id, j);
      if ((j.mode || "remote") === "remote" && (j.status === "queued" || j.status === "retrying")) queue.push(j.id);
    } catch (e) { console.error("Cannot restore job", name, safeError(e)); }
  }
  queue.sort((a, b) => (jobs.get(a)?.created || 0) - (jobs.get(b)?.created || 0));
  void pump();
}
async function pump() {
  if (running) return;
  running = true;
  try {
    while (queue.length) {
      const id = queue.shift(), j = jobs.get(id);
      if (!j || !["queued", "retrying"].includes(j.status)) continue;
      await run(j);
    }
  } finally { running = false; }
}

export async function encodeFrames({ width, height, fps, frames, ffmpegPath, out, drawFrame, onProgress }) {
  const tmp = out + ".part.mp4";
  try { fs.rmSync(tmp, { force: true }); } catch {}
  const ff = spawn(ffmpegPath, [
    "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgba",
    "-s", `${width}x${height}`, "-r", String(fps), "-i", "-",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
    "-pix_fmt", "yuv420p", "-movflags", "+faststart", tmp,
  ], { stdio: ["pipe", "ignore", "pipe"] });
  let err = "";
  ff.stderr.on("data", (d) => { err = (err + d.toString()).slice(-8000); });
  const done = new Promise((resolve, reject) => {
    ff.on("error", reject);
    ff.on("close", (code) => code === 0 ? resolve() : reject(new Error(`ffmpeg exit ${code}: ${err.slice(-1500)}`)));
  });
  try {
    for (let i = 0; i < frames; i++) {
      const buf = await drawFrame(i);
      if (!ff.stdin.write(buf)) await new Promise((resolve, reject) => {
        ff.stdin.once("drain", resolve);
        ff.stdin.once("error", reject);
      });
      if (onProgress && (i % 6 === 0 || i === frames - 1)) onProgress((i + 1) / frames);
    }
    ff.stdin.end();
    await done;
    const stat = fs.statSync(tmp);
    if (!stat.size) throw new Error("FFmpeg создал пустой MP4.");
    fs.renameSync(tmp, out);
  } catch (e) {
    ff.kill("SIGKILL");
    try { fs.rmSync(tmp, { force: true }); } catch {}
    throw e;
  }
}

// Проверка декодирования всего потока плюс контейнера и метаданных через FFmpeg.
export async function verifyMp4(file, expected) {
  if (!fs.existsSync(file)) throw new Error("MP4 не найден.");
  const stat = fs.statSync(file);
  if (stat.size < 1024) throw new Error(`MP4 слишком мал (${stat.size} байт).`);
  const fd = fs.openSync(file, "r");
  const header = Buffer.alloc(64);
  fs.readSync(fd, header, 0, 64, 0); fs.closeSync(fd);
  if (header.toString("ascii", 4, 8) !== "ftyp") throw new Error("Некорректный MP4-контейнер: отсутствует ftyp.");
  const ffmpegPath = (await import("ffmpeg-static")).default;
  const probe = await new Promise((resolve, reject) => {
    const p = spawn(ffmpegPath, ["-hide_banner", "-i", file, "-f", "null", "-"], { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    p.stderr.on("data", d => stderr = (stderr + d.toString()).slice(-12000));
    p.on("error", reject);
    p.on("close", code => {
      if (code !== 0) reject(new Error("Проверка декодирования MP4 не пройдена: " + stderr.slice(-1200)));
      else resolve(stderr);
    });
  });
  const meta = String(probe);
  const dim = meta.match(/(\d{2,5})x(\d{2,5})/);
  const fps = meta.match(/([\d.]+)\s*fps/);
  const dur = meta.match(/Duration:\s*(\d+):(\d+):([\d.]+)/);
  if (!dim || Number(dim[1]) !== expected.width || Number(dim[2]) !== expected.height)
    throw new Error(`Разрешение MP4 не соответствует ${expected.width}x${expected.height}.`);
  if (!fps || Math.abs(Number(fps[1]) - expected.fps) > 0.01)
    throw new Error(`Частота кадров MP4 не соответствует ${expected.fps} FPS.`);
  const seconds = dur ? Number(dur[1]) * 3600 + Number(dur[2]) * 60 + Number(dur[3]) : NaN;
  if (!Number.isFinite(seconds) || Math.abs(seconds - expected.duration) > Math.max(0.12, 1 / expected.fps * 2))
    throw new Error(`Длительность MP4 (${seconds}) не соответствует раскадровке (${expected.duration}).`);
  return { size: stat.size, width: Number(dim[1]), height: Number(dim[2]), fps: Number(fps[1]), duration: seconds, decoded: true };
}

async function persistToS3(j) {
  if (!process.env.S3_BUCKET) return null;
  const { S3Client, PutObjectCommand } = await import("@aws-sdk/client-s3");
  const client = new S3Client({
    region: process.env.S3_REGION || "auto",
    endpoint: process.env.S3_ENDPOINT || undefined,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
    credentials: process.env.S3_ACCESS_KEY_ID ? {
      accessKeyId: process.env.S3_ACCESS_KEY_ID,
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
    } : undefined,
  });
  const key = `${process.env.S3_PREFIX || "claude-animation"}/${j.id}.mp4`;
  await client.send(new PutObjectCommand({
    Bucket: process.env.S3_BUCKET, Key: key,
    Body: fs.createReadStream(j.file), ContentLength: fs.statSync(j.file).size, ContentType: "video/mp4",
    Metadata: { "job-id": j.id, title: encodeURIComponent(j.title || "") },
  }));
  const head = await client.send(new HeadObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }));
  if (!head.ContentLength || head.ContentLength !== fs.statSync(j.file).size) throw new Error("S3: проверка размера загруженного MP4 не пройдена.");
  j.storage = { type: "s3", bucket: process.env.S3_BUCKET, key, size: head.ContentLength };
  return j.storage;
}

async function run(j) {
  try {
    j.status = "rendering"; j.error = null; j.attempts = (j.attempts || 0) + 1;
    addDiagnostic(j, "info", `Начат рендер, попытка ${j.attempts}.`);
    const { createCanvas, GlobalFonts } = await import("@napi-rs/canvas");
    const ffmpegPath = (await import("ffmpeg-static")).default;
    const fontFile = path.join(here, "DejaVuSans-Bold.ttf");
    if (fs.existsSync(fontFile)) GlobalFonts.registerFromPath(fontFile, "VidFont");
    const R = createRenderer({ createCanvas: (w, h) => createCanvas(w, h), font: "'VidFont','DejaVu Sans',sans-serif" });
    const total = R.setData(j.data);
    const fps = 30, width = 1080, height = 1920, K = width / R.W;
    const cv = createCanvas(width, height), ctx = cv.getContext("2d");
    const frames = Math.round(total * fps);
    j.totalFrames = frames; j.totalSeconds = total; persist(j);
    await encodeFrames({
      width, height, fps, frames, ffmpegPath, out: j.file,
      drawFrame: async (i) => {
        R.draw(ctx, Math.min(i / fps, total - 0.001), K);
        if (i % 12 === 0) await new Promise(resolve => setImmediate(resolve));
        return cv.data();
      },
      onProgress: p => { j.progress = p; if (Math.round(p * 100) % 5 === 0) persist(j); },
    });
    j.status = "verifying"; persist(j);
    j.verification = await verifyMp4(j.file, { width, height, fps, duration: total });
    if (process.env.S3_BUCKET) {
      j.status = "uploading"; persist(j);
      await persistToS3(j);
    }
    j.status = "done"; j.progress = 1; j.completed = Date.now(); j.error = null;
    addDiagnostic(j, "info", "MP4 проверен и сохранён.", JSON.stringify(j.verification));
  } catch (e) {
    j.error = safeError(e);
    addDiagnostic(j, "error", "Ошибка рендеринга.", j.error);
    if (j.attempts <= MAX_RETRIES) {
      j.status = "retrying"; persist(j);
      await new Promise(resolve => setTimeout(resolve, Math.min(15000, 1500 * j.attempts)));
      queue.push(j.id);
    } else {
      j.status = "error"; persist(j);
    }
  }
}

export function getLocalDeviceProfile() {
  try { return JSON.parse(fs.readFileSync(DEVICE_PROFILE_FILE, "utf8")); } catch { return null; }
}
export function saveLocalDeviceProfile(profile) {
  const normalized = {
    model: String(profile.model || "").slice(0, 120), processor: String(profile.processor || "").slice(0, 120),
    ramTotalMb: Number(profile.ramTotalMb), ramAvailableMb: Number(profile.ramAvailableMb),
    storageFreeMb: Number(profile.storageFreeMb), os: String(profile.os || "").slice(0, 80),
    osVersion: String(profile.osVersion || "").slice(0, 80), updated: new Date().toISOString(),
  };
  if (!normalized.model || !normalized.processor || !normalized.os || !normalized.osVersion ||
      ![normalized.ramTotalMb, normalized.ramAvailableMb, normalized.storageFreeMb].every(n => Number.isFinite(n) && n > 0) ||
      normalized.ramAvailableMb > normalized.ramTotalMb) throw new Error("Некорректный профиль устройства.");
  atomicJson(DEVICE_PROFILE_FILE, normalized); return normalized;
}
export function createLocalJob(data) {
  bootstrap();
  const profile = getLocalDeviceProfile();
  if (!profile) throw new Error("Сначала сохраните профиль локального устройства через set_local_device_profile.");
  const id = randomBytes(8).toString("hex");
  const totalSeconds = (data.scenes || []).reduce((sum, scene) => sum + (scene.duration || 4), 0);
  const available = profile.ramAvailableMb;
  const width = available < 900 ? 480 : available < 1600 ? 720 : 1080;
  const height = Math.round(width * 16 / 9);
  const fps = available < 900 ? 20 : available < 1600 ? 24 : 30;
  const settings = { width, height, fps, quality: available < 900 ? "balanced" : "high", encoder: "h264", strategy: "sequential-scenes", maxWorkingSetMb: Math.max(256, Math.floor(available * 0.55)) };
  const j = { id, title: data.title || "Untitled", data: structuredClone(data), mode: "local", device: profile,
    settings, status: "waiting_for_local_device", progress: 0, file: null, outputPath: null,
    created: Date.now(), updated: Date.now(), attempts: 0, totalSeconds, diagnostics: [], localClaimed: false };
  jobs.set(id, j); persist(j); return id;
}
export function claimLocalJob() {
  bootstrap();
  const j = [...jobs.values()].filter(x => x.mode === "local" && x.status === "waiting_for_local_device" && !x.localClaimed).sort((a,b) => a.created-b.created)[0];
  if (!j) return null;
  j.localClaimed = true; j.status = "preparing_local"; j.progress = 0; persist(j);
  return { job: publicJob(j), storyboard: j.data, settings: j.settings };
}
export function updateLocalJob(id, update) {
  bootstrap(); const j = jobs.get(id);
  if (!j || j.mode !== "local") return null;
  const allowed = new Set(["preparing_local", "rendering_local", "verifying_local", "done_local", "error_local"]);
  if (update.status && !allowed.has(update.status)) throw new Error("Недопустимый статус локального задания.");
  if (update.status) j.status = update.status;
  if (Number.isFinite(update.progress)) j.progress = Math.max(0, Math.min(1, update.progress));
  if (update.outputPath) j.outputPath = String(update.outputPath).slice(0, 500);
  if (update.error) j.error = String(update.error).slice(0, 2000);
  if (update.device) j.device = { ...j.device, ...update.device };
  if (update.verification) j.verification = update.verification;
  persist(j); return publicJob(j);
}
export function startVideoJob(data) {
  bootstrap();
  const id = randomBytes(8).toString("hex");
  const totalSeconds = (data.scenes || []).reduce((sum, scene) => sum + (scene.duration || 4), 0);
  const j = {
    id, title: data.title || "Untitled", data: structuredClone(data),
    status: "queued", progress: 0, file: videoPath(id),
    created: Date.now(), updated: Date.now(), attempts: 0, totalSeconds, diagnostics: [],
  };
  jobs.set(id, j); persist(j); queue.push(id); void pump();
  return id;
}
export function getJob(id) { bootstrap(); const j = jobs.get(id); return j ? publicJob(j) : null; }
export function getJobData(id) { bootstrap(); return jobs.get(id)?.data || null; }
export function listJobs(limit = 30) {
  bootstrap();
  return [...jobs.values()].sort((a,b) => b.created-a.created).slice(0, Math.min(100, Math.max(1, limit))).map(publicJob);
}
export function retryJob(id) {
  bootstrap();
  const j = jobs.get(id);
  if (!j) return { ok: false, error: "Задание не найдено." };
  if (["queued", "rendering", "verifying", "uploading", "retrying", "preparing_local", "rendering_local", "verifying_local"].includes(j.status)) return { ok: false, error: `Задание уже выполняется (${j.status}).` };
  if (j.mode === "local") {
    j.status = "waiting_for_local_device"; j.localClaimed = false; j.progress = 0; j.error = null;
    j.outputPath = null; j.verification = null; persist(j);
    return { ok: true, job: publicJob(j) };
  }
  j.status = "queued"; j.progress = 0; j.error = null; j.attempts = 0;
  try { fs.rmSync(j.file, { force: true }); } catch {}
  persist(j); queue.push(id); void pump();
  return { ok: true, job: publicJob(j) };
}
export function diagnostics() {
  bootstrap();
  const mem = process.memoryUsage();
  return {
    uptimeSeconds: Math.round(process.uptime()), node: process.version,
    memory: { rss: mem.rss, heapUsed: mem.heapUsed, heapTotal: mem.heapTotal, external: mem.external },
    storage: { dataDir: DATA_DIR, writable: fs.existsSync(DATA_DIR), s3Configured: Boolean(process.env.S3_BUCKET) },
    queueLength: queue.length, running, jobs: listJobs(20),
  };
}
export function renderBundle(id) {
  bootstrap();
  const j = jobs.get(id);
  if (!j) return null;
  return {
    format: "claude-animation-render-bundle-v1",
    job: { id: j.id, title: j.title, totalSeconds: j.totalSeconds, status: j.status },
    storyboard: j.data,
    rendererSource: fs.readFileSync(path.join(here, "renderer.cjs"), "utf8"),
    storyboardValidatorSource: fs.readFileSync(path.join(here, "storyboard.mjs"), "utf8"),
    renderEngineSource: fs.readFileSync(path.join(here, "video.mjs"), "utf8"),
    packageManifest: JSON.parse(fs.readFileSync(path.join(here, "package.json"), "utf8")),
    fontBase64: fs.existsSync(path.join(here, "DejaVuSans-Bold.ttf")) ? fs.readFileSync(path.join(here, "DejaVuSans-Bold.ttf")).toString("base64") : null,
    renderInstructions: "Execute with Node.js >=20, @napi-rs/canvas, ffmpeg-static. Keep 1080x1920, 30fps, original renderer.cjs and original FFmpeg parameters. This bundle enables transfer to an external compatible worker; ChatGPT alone does not provide a persistent Node.js server or automatic FFmpeg execution.",
  };
}

export async function serveVideo(req, res) {
  bootstrap();
  const url = new URL(req.url, "http://localhost");
  const match = /^\/v\/([a-f0-9]+)\.mp4$/.exec(url.pathname);
  const j = match && jobs.get(match[1]);
  if (!j) { res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Видео не найдено."); return; }
  if (j.status === "done" && !fs.existsSync(j.file) && j.storage?.type === "s3") {
    try {
      const { S3Client, GetObjectCommand } = await import("@aws-sdk/client-s3");
      const client = new S3Client({
        region: process.env.S3_REGION || "auto", endpoint: process.env.S3_ENDPOINT || undefined,
        forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
        credentials: process.env.S3_ACCESS_KEY_ID ? { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY } : undefined,
      });
      const obj = await client.send(new GetObjectCommand({ Bucket: j.storage.bucket, Key: j.storage.key }));
      res.writeHead(200, { "Content-Type": "video/mp4", "Accept-Ranges": "none", "Content-Length": obj.ContentLength || j.storage.size, "Content-Disposition": `inline; filename="${j.id}.mp4"` });
      obj.Body.pipe(res); return;
    } catch (e) {
      res.writeHead(503, { "Content-Type": "text/plain; charset=utf-8" }).end("Видео в S3 временно недоступно: " + safeError(e)); return;
    }
  }
  if (j.status === "done" && fs.existsSync(j.file)) {
    const size = fs.statSync(j.file).size;
    const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || "");
    if (range) {
      const start = range[1] ? Number(range[1]) : 0, end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      if (start > end || start >= size) { res.writeHead(416, { "Content-Range": `bytes */${size}` }).end(); return; }
      res.writeHead(206, { "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": end-start+1 });
      fs.createReadStream(j.file, { start, end }).pipe(res);
    } else {
      res.writeHead(200, { "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Content-Length": size, "Content-Disposition": `inline; filename="${j.id}.mp4"` });
      fs.createReadStream(j.file).pipe(res);
    }
    return;
  }
  const page = (body, refresh) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${refresh ? '<meta http-equiv="refresh" content="3">' : ""}<body style="font-family:system-ui;background:#111;color:#fff;display:grid;place-items:center;height:100vh;margin:0;text-align:center;padding:0 24px">${body}</body>`;
  const escaped = (j.error || "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  if (["error"].includes(j.status)) { res.writeHead(500, { "Content-Type": "text/html; charset=utf-8" }).end(page(`<div>Не получилось собрать видео.<br><small>${escaped}</small></div>`)); return; }
  const pct = Math.round((j.progress || 0) * 100);
  res.writeHead(202, { "Content-Type": "text/html; charset=utf-8", "Retry-After": "3" }).end(page(`<div>${j.status === "queued" ? "В очереди…" : j.status === "retrying" ? "Повторная попытка…" : j.status === "verifying" ? "Проверяю MP4…" : j.status === "uploading" ? "Сохраняю видео…" : "Рисую видео: " + pct + "%"}<br><small>Задание: ${j.id}</small></div>`, true));
}

// Не удаляем файлы по умолчанию. Настраиваемая очистка включается только явно.
if (RETENTION_DAYS > 0) setInterval(() => {
  const cutoff = Date.now() - RETENTION_DAYS * 86400000;
  for (const j of jobs.values()) if (j.status === "done" && j.completed && j.completed < cutoff) {
    try { fs.rmSync(j.file, { force: true }); } catch {}
    try { fs.rmSync(jobPath(j.id), { force: true }); } catch {}
    jobs.delete(j.id);
  }
}, 6 * 60 * 60 * 1000).unref();

bootstrap();
