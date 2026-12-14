// Серверный рендер: отрисовка кадров (@napi-rs/canvas) -> ffmpeg -> MP4 в /tmp.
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

export const jobs = new Map(); // id -> {status, progress, file, error, created}
const OUT_DIR = path.join(os.tmpdir(), "plugin-videos");
fs.mkdirSync(OUT_DIR, { recursive: true });

// Общая часть: кадры -> ffmpeg. Вынесена отдельно, чтобы её можно было проверить без canvas.
export async function encodeFrames({ width, height, fps, frames, ffmpegPath, out, drawFrame, onProgress }) {
  const tmp = out + ".part.mp4";
  const ff = spawn(ffmpegPath, [
    "-y", "-v", "error",
    "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${width}x${height}`, "-r", String(fps), "-i", "-",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
    "-movflags", "+faststart", tmp,
  ], { stdio: ["pipe", "ignore", "pipe"] });
  let err = "";
  ff.stderr.on("data", (d) => (err += d));
  const done = new Promise((res, rej) => {
    ff.on("error", rej);
    ff.on("close", (code) => (code === 0 ? res() : rej(new Error("ffmpeg: " + err.slice(-400)))));
  });
  ff.stdin.on("error", () => {});
  for (let i = 0; i < frames; i++) {
    const buf = await drawFrame(i);
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
    if (onProgress && i % 6 === 0) onProgress((i + 1) / frames);
  }
  ff.stdin.end();
  await done;
  fs.renameSync(tmp, out);
}

let chain = Promise.resolve(); // рендерим по одному, чтобы не упереться в память

export function startVideoJob(data) {
  const id = randomBytes(6).toString("hex");
  const job = { status: "queued", progress: 0, file: path.join(OUT_DIR, id + ".mp4"), created: Date.now() };
  jobs.set(id, job);
  chain = chain.then(() => run(job, data)).catch(() => {});
  return id;
}

async function run(job, data) {
  try {
    job.status = "rendering";
    const { createCanvas, GlobalFonts } = await import("@napi-rs/canvas");
    const ffmpegPath = (await import("ffmpeg-static")).default;
    const fontFile = path.join(here, "DejaVuSans-Bold.ttf");
    if (fs.existsSync(fontFile)) GlobalFonts.registerFromPath(fontFile, "VidFont");
    const R = createRenderer({ createCanvas: (w, h) => createCanvas(w, h), font: "'VidFont','DejaVu Sans',sans-serif" });
    const total = R.setData(data);
    const fps = 30, width = 1080, height = 1920, K = width / R.W;
    const cv = createCanvas(width, height), ctx = cv.getContext("2d");
    const frames = Math.round(total * fps);
    await encodeFrames({
      width, height, fps, frames, ffmpegPath, out: job.file,
      drawFrame: async (i) => {
        R.draw(ctx, Math.min(i / fps, total - 0.001), K);
        if (i % 12 === 0) await new Promise((r) => setImmediate(r)); // дать серверу отвечать
        return cv.data();
      },
      onProgress: (p) => (job.progress = p),
    });
    job.status = "done"; job.progress = 1;
  } catch (e) {
    job.status = "error"; job.error = String(e && e.message || e);
    console.error("video job failed:", job.error);
  }
}

setInterval(() => {
  const old = Date.now() - 60 * 60 * 1000;
  for (const [id, j] of jobs) if (j.created < old) { try { fs.unlinkSync(j.file); } catch {} jobs.delete(id); }
}, 10 * 60 * 1000).unref();

// HTTP: GET /v/<id>.mp4
export function serveVideo(req, res) {
  const m = /^\/v\/([a-f0-9]+)\.mp4/.exec(req.url);
  const job = m && jobs.get(m[1]);
  if (!job) { res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Видео не найдено или уже удалено."); return; }
  if (job.status === "done") {
    const size = fs.statSync(job.file).size, range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || "");
    if (range) {
      const start = range[1] ? +range[1] : 0, end = range[2] ? Math.min(+range[2], size - 1) : size - 1;
      res.writeHead(206, { "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": end - start + 1 });
      fs.createReadStream(job.file, { start, end }).pipe(res);
    } else {
      res.writeHead(200, { "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Content-Length": size, "Content-Disposition": 'inline; filename="video.mp4"' });
      fs.createReadStream(job.file).pipe(res);
    }
    return;
  }
  const page = (body, refresh) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${refresh ? '<meta http-equiv="refresh" content="3">' : ""}<body style="font-family:system-ui;background:#111;color:#fff;display:grid;place-items:center;height:100vh;margin:0;text-align:center;padding:0 24px">${body}</body>`;
  if (job.status === "error") { res.writeHead(500, { "Content-Type": "text/html; charset=utf-8" }).end(page(`<div>Не получилось собрать видео.<br><small>${job.error.replace(/</g, "&lt;")}</small></div>`)); return; }
  const pct = Math.round(job.progress * 100);
  res.writeHead(202, { "Content-Type": "text/html; charset=utf-8", "Retry-After": "3" }).end(page(`<div>${job.status === "queued" ? "В очереди…" : "Рисую видео: " + pct + "%"}<br><small>Страница обновится сама, когда файл будет готов.</small></div>`, true));
}
