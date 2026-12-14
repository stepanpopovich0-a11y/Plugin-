// ChatGPT app (MCP): анимации в чате (render_animation) и готовые MP4-видео ссылкой (make_video).
import http from "node:http";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { validate, BACKGROUNDS, POSES, MOODS, KINDS, ENTERS } from "./storyboard.mjs";
import { startVideoJob, serveVideo } from "./video.mjs";

const PORT = process.env.PORT || 8787;
const BASE = (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${PORT}`).replace(/\/$/, "");
const TEMPLATE_URI = "ui://widget/animation.html";

const INSTRUCTIONS = `
Как делать анимации и видео в этом приложении. Следуй порядку, не пропуская шагов.

1. Мысль. Сформулируй одной фразой, что зритель должен ПОНЯТЬ или почувствовать. Если фразы нет, видео не нужно.
2. Раскадровка до кода. 3-6 сцен по 3-6 секунд: завязка (крючок), развитие, кульминация, поворот. Финал должен переворачивать начало.
   У каждой сцены: короткий headline (до 24 знаков), subtitle (до 38), один главный актёр, одна идея.
3. Один герой, остальные массовка. Герой крупно в центре, массовка по краям (x 10-35 и 65-90), не ближе 15 к герою.
4. Цвет и смысл. Смена фона day -> night или полоска meter показывают перемену. Конфетти (confetti) только на радость.
5. Проверка. Вызови check_storyboard и исправь ВСЕ errors и warnings. Только потом make_video.
6. После make_video отдай пользователю ссылку и скажи, что файл будет готов через 1-3 минуты, а страница обновится сама.
7. Не пиши длинный пересказ. Одна строка: что в видео и ссылка.

Для схем, объяснений и графиков в чате используй render_animation (SVG), а не видео.
Стиль: плоские заливки, толстые тёмные контуры, яркие цвета, жирные короткие надписи.
`.trim();

const actorSchema = z.object({
  kind: z.enum(KINDS).describe("hero = главный герой в плаще с буквой M; person = прохожий; car = машина"),
  x: z.number().min(0).max(100).optional().describe("Позиция по горизонтали, % ширины"),
  y: z.number().min(40).max(95).optional().describe("Ноги по вертикали, % высоты (по умолчанию 82-84)"),
  scale: z.number().min(0.5).max(1.6).optional(),
  pose: z.enum(POSES).optional().describe("idle, cheer (руки вверх), shock, lift (держит над головой), point, flex"),
  mood: z.enum(MOODS).optional().describe("happy, joy (зажмурился), shock, sad, angry"),
  enter: z.enum(ENTERS).optional().describe("Откуда выезжает в начале сцены"),
  holding: z.enum(["car"]).optional().describe("Что держит над головой (только вместе с pose=lift)"),
  fly: z.boolean().optional().describe("Парит в воздухе"),
  cape: z.boolean().optional().describe("Дать плащ обычному человеку"),
  flip: z.boolean().optional(),
  color: z.string().optional().describe("Цвет одежды, hex"),
});
const sceneSchema = z.object({
  duration: z.number().min(2).max(8).default(4).describe("Секунды"),
  background: z.enum(BACKGROUNDS).default("day"),
  headline: z.string().describe("Крупный жёлтый заголовок, до 24 знаков"),
  subtitle: z.string().optional().describe("Белая строка под заголовком, до 38 знаков"),
  caption: z.string().optional().describe("Белая плашка-реплика внизу, до 26 знаков"),
  meter: z.object({ label: z.string(), from: z.number().min(0).max(100), to: z.number().min(0).max(100) }).optional()
    .describe("Полоска-индикатор под заголовком, плавно меняется от from к to"),
  confetti: z.boolean().optional(),
  rays: z.boolean().optional().describe("Лучи света за героями"),
  actors: z.array(actorSchema).max(8),
});
const storyShape = {
  title: z.string().describe("Название видео"),
  signs: z.array(z.string()).max(3).optional().describe("Вывески магазинов на фоне, по умолчанию КОФЕ/КНИГИ/ПЕКАРНЯ"),
  scenes: z.array(sceneSchema).min(2).max(8),
};

const widgetHtml = `<!doctype html>
<html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  html,body{margin:0;background:transparent;font-family:system-ui,sans-serif}
  #t{font-size:14px;font-weight:600;padding:6px 4px}
  iframe{width:100%;border:0;display:block;background:transparent}
  #bar{display:flex;gap:8px;padding:6px 0}
  button{border:1px solid #8884;background:transparent;color:inherit;border-radius:8px;padding:4px 10px;cursor:pointer}
</style>
<body>
<div id="t"></div>
<iframe id="f" sandbox="allow-scripts" style="height:360px"></iframe>
<div id="bar"><button id="r">Replay</button></div>
<script>
const f = document.getElementById("f"), t = document.getElementById("t");
let last = null;
function wrap(code){
  const base = '<style>:root{color-scheme:light dark}html,body{margin:0;height:100%;background:transparent;color:CanvasText;font-family:system-ui,sans-serif}svg{width:100%;height:auto;display:block}</style>';
  return '<!doctype html><meta charset="utf-8">' + base + code;
}
function render(d){
  if(!d || !d.code) return;
  last = d;
  t.textContent = d.title || "";
  f.style.height = (d.height || 360) + "px";
  f.srcdoc = wrap(d.code);
}
document.getElementById("r").onclick = () => last && (f.srcdoc = f.srcdoc);
window.addEventListener("message", (e) => {
  const m = e.data;
  if (m && m.jsonrpc === "2.0" && m.method === "ui/notifications/tool-result") {
    render((m.params || {}).structuredContent);
  }
});
parent.postMessage({jsonrpc:"2.0",id:1,method:"ui/initialize",params:{
  appInfo:{name:"animation-renderer",version:"2.0.0"},appCapabilities:{},protocolVersion:"2025-06-18"}}, "*");
parent.postMessage({jsonrpc:"2.0",method:"ui/notifications/initialized",params:{}}, "*");
if (window.openai && window.openai.toolOutput) render(window.openai.toolOutput);
</script></body></html>`;

function issuesText(v) {
  const lines = [];
  if (v.errors.length) lines.push("ОШИБКИ (исправь обязательно):", ...v.errors.map((x) => "- " + x));
  if (v.warnings.length) lines.push("ЗАМЕЧАНИЯ (исправь, если нет веской причины):", ...v.warnings.map((x) => "- " + x));
  if (v.tips.length) lines.push("СОВЕТЫ:", ...v.tips.map((x) => "- " + x));
  return lines.join("\n") || "Раскадровка чистая.";
}

function makeServer() {
  const server = new McpServer({ name: "animation-renderer", version: "2.0.0" }, { instructions: INSTRUCTIONS });

  server.registerResource("animation-widget", TEMPLATE_URI, {}, async () => ({
    contents: [{ uri: TEMPLATE_URI, mimeType: "text/html;profile=mcp-app", text: widgetHtml, _meta: { ui: { prefersBorder: true } } }],
  }));

  server.registerTool(
    "render_animation",
    {
      title: "Render animation",
      description:
        "Inline animated SVG/HTML for explanations, diagrams, process flows (shown in chat). Self-contained, " +
        "transparent background, currentColor for text/strokes, 2-6 s loop, no external URLs. " +
        "For story videos as a file use make_video instead.",
      inputSchema: {
        title: z.string().describe("Short title shown above the animation"),
        kind: z.enum(["svg", "html"]).describe("Type of code"),
        code: z.string().describe("Complete SVG markup or HTML fragment"),
        height: z.number().int().min(120).max(900).default(360).describe("Height in px"),
      },
      _meta: { ui: { resourceUri: TEMPLATE_URI }, "openai/outputTemplate": TEMPLATE_URI },
    },
    async ({ title, kind, code, height }) => ({
      content: [{ type: "text", text: `Rendered animation: ${title}` }],
      structuredContent: { title, kind, code, height },
    })
  );

  server.registerTool(
    "check_storyboard",
    {
      title: "Check storyboard",
      description:
        "ВСЕГДА вызывай перед make_video. Проверяет раскадровку: длины текста, число персонажей, позы, " +
        "перекрытия, сюжетную дугу. Возвращает ошибки и советы. Исправь и вызови снова, пока не станет чисто.",
      inputSchema: storyShape,
    },
    async (args) => {
      const v = validate(args);
      return { content: [{ type: "text", text: (v.ok ? "OK, можно рендерить.\n" : "Нельзя рендерить.\n") + issuesText(v) + `\nВсего ${v.total} с.` }] };
    }
  );

  server.registerTool(
    "make_video",
    {
      title: "Make video file",
      description:
        "Собирает настоящий MP4 (вертикальный 9:16, мультяшный плоский стиль) и возвращает ССЫЛКУ на файл. " +
        "Сначала check_storyboard. Файл готовится 1-3 минуты; страница по ссылке обновляется сама. " +
        "Отдай пользователю ссылку одной строкой.",
      inputSchema: storyShape,
    },
    async (args) => {
      const v = validate(args);
      if (!v.ok) return { isError: true, content: [{ type: "text", text: "Видео не запущено.\n" + issuesText(v) }] };
      const id = startVideoJob(args);
      const url = `${BASE}/v/${id}.mp4`;
      return {
        content: [{ type: "text", text: `Видео «${args.title}» (${v.total} с) рендерится. Ссылка: ${url}\nФайл будет готов через 1-3 минуты, страница обновится сама.` + (v.warnings.length ? "\n" + issuesText({ ...v, errors: [], tips: [] }) : "") }],
        structuredContent: { url, seconds: v.total },
      };
    }
  );
  return server;
}

http.createServer(async (req, res) => {
  if (req.url.startsWith("/v/")) return serveVideo(req, res);
  if (req.url === "/" || req.url === "/health") { res.writeHead(200, { "Content-Type": "text/plain" }).end("ok"); return; }
  if (!req.url.startsWith("/mcp")) { res.writeHead(404).end(); return; }
  const server = makeServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => { transport.close(); server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res);
}).listen(PORT, () => console.log("MCP on :" + PORT + "/mcp, public base " + BASE));
