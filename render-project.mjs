import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import ffmpegPath from "ffmpeg-static";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { createRenderer } = require("./renderer.cjs");
const here = path.dirname(fileURLToPath(import.meta.url));
const input = path.resolve(process.argv[2] || path.join(here, "animation.json"));
const output = path.resolve(process.argv[3] || path.join(here, "animation.mp4"));
const fps = Number(process.env.RENDER_FPS || 30);
const width = Number(process.env.RENDER_WIDTH || 1080);
const height = Number(process.env.RENDER_HEIGHT || 1920);
if (!fs.existsSync(input)) throw new Error(`Не найден файл раскадровки: ${input}`);
const story = JSON.parse(fs.readFileSync(input, "utf8"));
const fontFile = path.join(here, "DejaVuSans-Bold.ttf");
if (fs.existsSync(fontFile)) GlobalFonts.registerFromPath(fontFile, "VidFont");
const renderer = createRenderer({ createCanvas: (w, h) => createCanvas(w, h), font: "'VidFont','DejaVu Sans',sans-serif" });
const duration = renderer.setData(story);
const frames = Math.ceil(duration * fps);
const canvas = createCanvas(width, height);
const ctx = canvas.getContext("2d");
const ff = spawn(ffmpegPath, ["-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${width}x${height}`, "-r", String(fps), "-i", "-", "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", output], { stdio: ["pipe", "ignore", "pipe"] });
let ffError = "";
ff.stderr.on("data", chunk => { ffError += chunk.toString(); });
const waitDrain = stream => new Promise((resolve, reject) => { stream.once("drain", resolve); stream.once("error", reject); });
try {
  for (let i = 0; i < frames; i++) {
    renderer.draw(ctx, Math.min(i / fps, duration - 0.001), width / renderer.W);
    if (!ff.stdin.write(canvas.data())) await waitDrain(ff.stdin);
  }
  ff.stdin.end();
  const exitCode = await new Promise((resolve, reject) => { ff.once("error", reject); ff.once("close", resolve); });
  if (exitCode !== 0) throw new Error(`FFmpeg завершился с кодом ${exitCode}: ${ffError}`);
  const stat = fs.statSync(output);
  if (stat.size < 1024) throw new Error("Созданный MP4 пустой или слишком мал.");
  console.log(JSON.stringify({ status: "rendered", input, output, durationSeconds: duration, frames, fps, width, height, bytes: stat.size }, null, 2));
} catch (error) {
  ff.stdin.destroy(); ff.kill("SIGKILL");
  try { fs.rmSync(output, { force: true }); } catch {}
  throw error;
}
