// ChatGPT app (MCP): готовые MP4-видео ссылкой (make_video) с проверкой раскадровки (check_storyboard).
import http from "node:http";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { validate, BACKGROUNDS, POSES, MOODS, KINDS, ENTERS } from "./storyboard.mjs";
import { startVideoJob, serveVideo } from "./video.mjs";

const PORT = process.env.PORT || 8787;
const BASE = (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${PORT}`).replace(/\/$/, "");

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

НИКОГДА не рисуй персонажей и сюжеты сам в SVG/HTML/canvas: рисует только make_video по готовому набору (герой, прохожие, машина, город).
Твоя работа: придумать сюжет и описать сцены данными. Стиль уже встроен.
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

function issuesText(v) {
  const lines = [];
  if (v.errors.length) lines.push("ОШИБКИ (исправь обязательно):", ...v.errors.map((x) => "- " + x));
  if (v.warnings.length) lines.push("ЗАМЕЧАНИЯ (исправь, если нет веской причины):", ...v.warnings.map((x) => "- " + x));
  if (v.tips.length) lines.push("СОВЕТЫ:", ...v.tips.map((x) => "- " + x));
  return lines.join("\n") || "Раскадровка чистая.";
}

function makeServer() {
  const server = new McpServer({ name: "animation-renderer", version: "2.0.0" }, { instructions: INSTRUCTIONS });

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
        "ЕДИНСТВЕННЫЙ способ сделать анимацию или видео с персонажами: не рисуй сам. Собирает настоящий MP4 (вертикальный 9:16, мультяшный плоский стиль) и возвращает ССЫЛКУ на файл. " +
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
