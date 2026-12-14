// ChatGPT app (MCP): генерация раскадровок и экспорт исходного кода готовой анимации.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { validate, BACKGROUNDS, POSES, MOODS, KINDS, ENTERS } from "./storyboard.mjs";
import {
  startVideoJob, createLocalJob, getLocalDeviceProfile, saveLocalDeviceProfile, claimLocalJob, updateLocalJob, serveVideo, getJob, listJobs, retryJob, diagnostics, renderBundle,
} from "./video.mjs";

const PORT = process.env.PORT || 8787;
const BASE = (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${PORT}`).replace(/\/$/, "");

const INSTRUCTIONS = `
Как делать анимации и видео в этом приложении. Следуй порядку.

1. Мысль и сценарий. Сформулируй одну мысль, которую зритель должен понять или почувствовать. Строй историю с крючком, развитием, кульминацией и запоминающимся поворотом.
2. Раскадровка. Обычно 3–6 сцен по 3–6 секунд. В каждой сцене укажи действие, headline (до 24 знаков), subtitle (до 38) и при необходимости caption.
3. Постоянные персонажи. Повторяющегося героя создай один раз в characters и используй тот же characterId. Сохраняй лицо, волосы и комплект одежды в продолжении истории. Одежду выбирай под сюжет; главный герой без плаща по умолчанию. Для массовки используй разных людей с разными причёсками, одеждой, ростом и оттенками кожи, не клонируй одного персонажа.
4. Композиция и ассеты. Планируй изображение слоями: дальний фон, архитектура, средний план, мебель и предметы, персонажи, частицы, заголовки и графика. Главный герой должен читаться сразу; массовка не перекрывает действие.
5. Сюжетные локации. Не выбирай фон случайно. Определи место из логики происходящего и заполни location: type, name, description, props, lighting, weather, continuityId. Типы-основы: day/night/sunset, park, interior, space, beach, school, street, apartment, house, alley, basement, castle, village, arena, locker-room, stadium, spaceship, station, alien-planet, forest, mountain, cave, restaurant, shop, hospital, factory, desert, snowy-town. Это не готовый каталог сюжетов: конкретную планировку, архитектуру и атмосферу опиши сам. В props укажи 2–6 важных объектов. Если герои возвращаются в то же место, используй тот же continuityId и сохраняй основные детали; при перемещении меняй локацию логично.
6. Свет и атмосфера. lighting и weather должны соответствовать месту и эмоции. Используй смену времени суток, контраст, дождь/снег и meter только если они усиливают историю.
7. Движение. Не делай слайд-шоу. Меняй позы и эмоции, используй входы персонажей, полёт, покачивание, частицы и camera.motion (push-in, pull-out, pan-left, pan-right, shake). Чередуй общие и крупные планы. Движение должно быть непрерывным: easing, циклическое покачивание, независимые фазы массовки, параллакс и движение частиц. Не ограничиваивай динамику одним появлением текста.
8. Эффекты и графика. По необходимости добавляй effects: crowd, rain, snow, fog, lightning, spotlight, dust, parallax. Используй их только если они помогают сюжету. Заголовки и реплики должны оставаться читаемыми и не закрывать лица. Фиксированный seed обеспечивает повторяемость кадров.
9. Проверка. Вызови check_storyboard. Исправь все ошибки; замечания исправляй, если нет сюжетной причины.
10. Экспорт проекта кодом. После завершения раскадровки ОБЯЗАТЕЛЬНО вызови export_animation_code с той же полной раскадровкой. Экспорт должен включать ВСЕ файлы, необходимые для последующего рендеринга: animation.json, renderer.cjs, storyboard.mjs, render-project.mjs, package.json и сжатый шрифт DejaVuSans-Bold.ttf.gz в Base64. Покажи все полученные файлы как код без сокращений; не заменяй код пересказом. НЕ вызывай make_video: плагин только создаёт анимацию и экспортирует проект, но не рендерит MP4.

Не заявляй, что рендерер анализирует референсное видео или генерирует фотореалистичные сцены. Это процедурная стилизованная 2D-графика на Canvas: он рисует доступные типы окружения, персонажей, предметы, эффекты и текст по заданным параметрам. location.description помогает модели спроектировать сцену, а реальное оформление сейчас строится типом локации и props. Рендерер не копирует пиксель-в-пиксель чужой ролик.
`.trim();

const lookSchema = {
  color: z.string().optional().describe("Цвет верхней одежды, hex"),
  pants: z.string().optional().describe("Цвет брюк, hex"),
  skin: z.string().optional().describe("Цвет кожи, hex"),
  hair: z.string().optional().describe("Цвет волос, hex"),
  cape: z.boolean().optional().describe("Плащ; по умолчанию отсутствует даже у героя"),
  capeColor: z.string().optional().describe("Цвет плаща, hex"),
  shoesColor: z.string().optional().describe("Цвет обуви, hex"),
  emblem: z.boolean().optional().describe("Показывать эмблему M у главного героя"),
};
const characterSchema = z.object({
  id: z.string().min(1).max(32).describe("Постоянный id персонажа, например max"),
  name: z.string().optional().describe("Имя персонажа"),
  ...lookSchema,
});
const actorSchema = z.object({
  kind: z.enum(KINDS).describe("hero = главный герой без плаща по умолчанию; person = человек; car = машина"),
  characterId: z.string().optional().describe("Ссылка на персонажа из characters для сохранения внешности и одежды между сценами"),
  x: z.number().min(0).max(100).optional().describe("Позиция по горизонтали, % ширины"),
  y: z.number().min(40).max(95).optional().describe("Ноги по вертикали, % высоты (по умолчанию 82-84)"),
  scale: z.number().min(0.5).max(1.6).optional(),
  pose: z.enum(POSES).optional().describe("idle, cheer (руки вверх), shock, lift (держит над головой), point, flex"),
  mood: z.enum(MOODS).optional().describe("happy, joy (зажмурился), shock, sad, angry"),
  enter: z.enum(ENTERS).optional().describe("Откуда выезжает в начале сцены"),
  holding: z.enum(["car"]).optional().describe("Что держит над головой (только вместе с pose=lift)"),
  fly: z.boolean().optional().describe("Парит в воздухе"),
  flip: z.boolean().optional(),
  ...lookSchema,
});
const locationSchema = z.object({
  type: z.enum(BACKGROUNDS).optional().describe("Тип локации/визуальная основа под конкретный сюжет"),
  name: z.string().max(80).optional().describe("Короткое имя места, например: Квартира Макса"),
  description: z.string().max(240).optional().describe("Конкретное описание пространства: архитектура, планировка, глубина, характерные детали"),
  props: z.array(z.string().max(50)).max(8).optional().describe("До 8 ключевых предметов окружения: стол, диван, вывеска, колонны и т.п."),
  lighting: z.string().max(80).optional().describe("Свет: неоновые лампы, утренний солнечный свет, мерцание и т.п."),
  weather: z.string().max(80).optional().describe("Погода, если сцена снаружи: дождь, снег, туман, ветер"),
  continuityId: z.string().max(40).optional().describe("Одинаковый id при возвращении в то же место — сохраняй его оформление"),
}).optional();
const sceneSchema = z.object({
  effects: z.array(z.enum(["crowd", "rain", "snow", "fog", "lightning", "spotlight", "dust", "parallax"])).max(7).optional().describe("Дополнительные анимированные эффекты сцены; выбирай только подходящие сюжету"),
  duration: z.number().min(2).max(8).default(4).describe("Секунды"),
  background: z.enum(BACKGROUNDS).default("day").describe("Совместимый резервный фон; при наличии location.type он задаёт локацию"),
  location: locationSchema,
  headline: z.string().describe("Крупный жёлтый заголовок, до 24 знаков"),
  subtitle: z.string().optional().describe("Белая строка под заголовком, до 38 знаков"),
  caption: z.string().optional().describe("Белая плашка-реплика внизу, до 26 знаков"),
  meter: z.object({ label: z.string(), from: z.number().min(0).max(100), to: z.number().min(0).max(100) }).optional()
    .describe("Полоска-индикатор под заголовком, плавно меняется от from к to"),
  confetti: z.boolean().optional(),
  rays: z.boolean().optional().describe("Лучи света за героями"),
  camera: z.object({
    zoom: z.number().min(0.8).max(1.6).optional().describe("Масштаб кадра: 1 = обычный"),
    panX: z.number().min(-180).max(180).optional().describe("Сдвиг камеры по X в условных пикселях"),
    panY: z.number().min(-180).max(180).optional().describe("Сдвиг камеры по Y в условных пикселях"),
    motion: z.enum(["push-in", "pull-out", "pan-left", "pan-right", "shake"]).optional().describe("Динамика камеры в течение сцены"),
  }).optional(),
  actors: z.array(actorSchema).max(8),
});
const storyShape = {
  title: z.string().describe("Название видео"),
  signs: z.array(z.string()).max(3).optional().describe("Вывески магазинов на фоне, по умолчанию КОФЕ/КНИГИ/ПЕКАРНЯ"),
  characters: z.array(characterSchema).max(12).optional().describe("Постоянные профили персонажей. Определи внешность и одежду здесь один раз и используй characterId в каждой сцене."),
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
  const server = new McpServer({ name: "animation-renderer", version: "3.0.0" }, { instructions: INSTRUCTIONS });

  server.registerTool(
    "check_storyboard",
    {
      title: "Check storyboard",
      description:
        "ВСЕГДА вызывай перед make_video. Проверяет раскадровку: длины текста, число персонажей, позы, " +
        "перекрытия, сюжетную дугу, непрерывность персонажей и окружения, набор эффектов. Возвращает ошибки и советы. Исправь и вызови снова, пока не станет чисто.",
      inputSchema: { ...storyShape, mode: z.enum(["remote", "local"]).optional().default("remote").describe("remote — существующий серверный рендер; local — только локальный исполнитель, без серверного fallback") },
    },
    async (args) => {
      const { mode = "remote", ...story } = args;
      const v = validate(story);
      return { content: [{ type: "text", text: (v.ok ? "OK, можно рендерить.\n" : "Нельзя рендерить.\n") + issuesText(v) + `\nВсего ${v.total} с.` }] };
    }
  );

  server.registerTool(
    "export_animation_code",
    {
      title: "Show completed animation source code",
      description:
        "ФИНАЛЬНЫЙ ШАГ после создания раскадровки. Экспортирует полный НЕОТРЕНДЕРЕННЫЙ проект в виде исходного кода: animation.json, renderer.cjs, storyboard.mjs, render-project.mjs, package.json и сжатый шрифт DejaVuSans-Bold.ttf.gz в Base64. Ничего не рендерит и не создаёт MP4. Всегда вызывай после check_storyboard. Покажи пользователю ВСЕ файлы как код без сокращений; не пропускай ресурсы и инструкции запуска.",
      inputSchema: { ...storyShape },
    },
    async (story) => {
      const v = validate(story);
      if (!v.ok) return { isError: true, content: [{ type: "text", text: "Сначала исправь раскадровку.\n" + issuesText(v) }] };
      const files = [
        ["animation.json", JSON.stringify(story, null, 2), "json"],
        ["renderer.cjs", await readFile(new URL("./renderer.cjs", import.meta.url), "utf8"), "javascript"],
        ["storyboard.mjs", await readFile(new URL("./storyboard.mjs", import.meta.url), "utf8"), "javascript"],
        ["render-project.mjs", await readFile(new URL("./render-project.mjs", import.meta.url), "utf8"), "javascript"],
        ["package.json", await readFile(new URL("./package.json", import.meta.url), "utf8"), "json"],
        ["DejaVuSans-Bold.ttf.gz.base64", gzipSync(await readFile(new URL("./DejaVuSans-Bold.ttf", import.meta.url))).toString("base64"), "text"],
      ];
      const projectInfo = {
        format: "claude-animation-source-v2",
        title: story.title,
        durationSeconds: v.total,
        rendered: false,
        files: files.map(([name]) => name),
        renderNote: "Полный исходный проект. MP4 не создавался. Сохраните файлы в одну папку, восстановите шрифт из Base64 и выполните npm install && npm run render."
      };
      const text = [
        "ПОЛНЫЙ ЭКСПОРТ НЕОТРЕНДЕРЕННОЙ АНИМАЦИИ — ТОЛЬКО ИСХОДНЫЙ КОД И РЕСУРСЫ",
        "Название: " + story.title,
        "Длительность: " + v.total + " секунд",
        "MP4 НЕ создавался. Ниже переданы все исходники и ресурс шрифта.",
        ...files.map(([name, body, language]) => "ФАЙЛ: " + name + "\n```" + language + "\n" + body + "\n```"),
        "Восстановление шрифта: декодируйте DejaVuSans-Bold.ttf.gz.base64 из Base64 в gzip-файл, затем распакуйте gzip в DejaVuSans-Bold.ttf.",
        "Запуск последующего рендеринга: npm install && npm run render -- animation.json animation.mp4",
        "Конец экспорта. Плагин ничего не рендерил и не создавал MP4."
      ].join("\n\n");
      return {
        content: [{ type: "text", text }],
        structuredContent: { ...projectInfo, storyboard: story, projectFiles: files.map(([name, content, language]) => ({ name, language, content })) }
      };
    }
  );

  server.registerTool(
    "make_video",
    {
      title: "Make video file",
      description:
        "УСТАРЕВШИЙ инструмент MP4-рендеринга. НЕ ВЫЗЫВАЙ для обычного процесса создания анимации. Используй export_animation_code: он показывает полный исходный код и ничего не рендерит.",
      inputSchema: { ...storyShape, mode: z.enum(["remote", "local"]).optional().default("remote").describe("remote — существующий серверный рендер; local — только локальный исполнитель, без серверного fallback") },
    },
    async (args) => {
      const { mode = "remote", ...story } = args;
      const v = validate(story);
      if (!v.ok) return { isError: true, content: [{ type: "text", text: "Видео не запущено.\n" + issuesText(v) }] };
      let id;
      try { id = mode === "local" ? createLocalJob(story) : startVideoJob(story); }
      catch (e) { return { isError: true, content: [{ type: "text", text: String(e.message || e) }] }; }
      const url = mode === "remote" ? `${BASE}/v/${id}.mp4` : null;
      const text = mode === "local"
        ? `LOCAL-задание «${story.title}» (${v.total} с) создано. Серверный рендер НЕ запускается. ID: ${id}. Smart LOCAL подобрал ${getJob(id)?.local?.settings?.width}x${getJob(id)?.local?.settings?.height}, ${getJob(id)?.local?.settings?.fps} FPS. Запустите локальный companion, подключённый к этому MCP-серверу. MP4 будет сохранён на устройстве companion; сервер получит только статус и путь, не видеофайл.`
        : `Видео «${story.title}» (${v.total} с) поставлено в очередь. ID: ${id}. Статус можно проверить через get_video_status. Ссылка: ${url}\nСтраница обновится сама, когда MP4 будет готов и проверен.`;
      return { content: [{ type: "text", text: text + (v.warnings.length ? "\n" + issuesText({ ...v, errors: [], tips: [] }) : "") }],
        structuredContent: { url, seconds: v.total, job_id: id, mode, status: mode === "local" ? "waiting_for_local_device" : "queued" } };
    }
  );
  server.registerTool(
    "set_local_device_profile",
    { title: "Save LOCAL device profile", description: "Один раз сохранить характеристики устройства для Smart LOCAL Render. Данные хранятся на сервере плагина как профиль выбора параметров; Companion дополнительно проверяет фактические ресурсы локально.", inputSchema: {
      model: z.string().min(1).max(120), processor: z.string().min(1).max(120),
      ramTotalMb: z.number().positive(), ramAvailableMb: z.number().positive(), storageFreeMb: z.number().positive(),
      os: z.string().min(1).max(80), osVersion: z.string().min(1).max(80),
    } },
    async (args) => { try { const profile = saveLocalDeviceProfile(args); return { content: [{ type: "text", text: "Профиль устройства сохранён: " + JSON.stringify(profile) }], structuredContent: profile }; }
      catch (e) { return { isError: true, content: [{ type: "text", text: String(e.message || e) }] }; } }
  );
  server.registerTool(
    "get_local_device_profile",
    { title: "Get LOCAL device profile", description: "Получить ранее сохранённый профиль устройства Smart LOCAL Render.", inputSchema: {} },
    async () => { const profile = getLocalDeviceProfile(); return profile ? { content: [{ type: "text", text: JSON.stringify(profile) }], structuredContent: profile } : { content: [{ type: "text", text: "Профиль устройства ещё не сохранён." }] }; }
  );

  server.registerTool(
    "get_video_status",
    { title: "Video job status", description: "Получить актуальный статус, прогресс, ошибки и результаты проверки задания рендеринга.", inputSchema: { job_id: z.string().regex(/^[a-f0-9]+$/) } },
    async ({ job_id }) => {
      const job = getJob(job_id);
      return job
        ? { content: [{ type: "text", text: JSON.stringify(job, null, 2) }], structuredContent: job }
        : { isError: true, content: [{ type: "text", text: "Задание не найдено." }] };
    }
  );

  server.registerTool(
    "list_video_jobs",
    { title: "List video jobs", description: "Список последних заданий, включая восстановленные после перезапуска.", inputSchema: { limit: z.number().int().min(1).max(100).optional() } },
    async ({ limit }) => {
      const result = listJobs(limit || 30);
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], structuredContent: { jobs: result } };
    }
  );

  server.registerTool(
    "get_renderer_diagnostics",
    { title: "Renderer diagnostics", description: "Диагностика сервера, памяти, очереди, хранилища и недавних заданий.", inputSchema: {} },
    async () => {
      const result = diagnostics();
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], structuredContent: result };
    }
  );

  server.registerTool(
    "retry_video_job",
    { title: "Retry video job", description: "Повторно поставить завершившееся ошибкой или прерванное задание в очередь с сохранённой исходной раскадровкой.", inputSchema: { job_id: z.string().regex(/^[a-f0-9]+$/) } },
    async ({ job_id }) => {
      const result = retryJob(job_id);
      return result.ok
        ? { content: [{ type: "text", text: JSON.stringify(result.job, null, 2) }], structuredContent: result.job }
        : { isError: true, content: [{ type: "text", text: result.error }] };
    }
  );

  server.registerTool(
    "export_render_bundle",
    { title: "Export fallback render bundle", description: "Экспортировать исходную раскадровку и неизменённый исходник Canvas-рендерера для передачи совместимому внешнему Node.js worker при недоступности основного сервера. Это не запускает Node.js внутри ChatGPT.", inputSchema: { job_id: z.string().regex(/^[a-f0-9]+$/) } },
    async ({ job_id }) => {
      const result = renderBundle(job_id);
      return result
        ? { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: { job: result.job, format: result.format, renderInstructions: result.renderInstructions } }
        : { isError: true, content: [{ type: "text", text: "Задание не найдено." }] };
    }
  );

  return server;
}

http.createServer(async (req, res) => {
  if (req.url.startsWith("/v/")) return serveVideo(req, res);
  const localToken = process.env.LOCAL_RENDER_TOKEN || "";
  const authLocal = () => Boolean(localToken) && req.headers.authorization === `Bearer ${localToken}`;
  if (req.url === "/api/local/next" && req.method === "GET") {
    if (!authLocal()) { res.writeHead(401).end("unauthorized"); return; }
    const task = claimLocalJob(); res.writeHead(task ? 200 : 204, { "Content-Type": "application/json" }); res.end(task ? JSON.stringify(task) : ""); return;
  }
  const localUpdate = /^\/api\/local\/jobs\/([a-f0-9]+)\/status$/.exec(new URL(req.url, BASE).pathname);
  if (localUpdate && req.method === "POST") {
    if (!authLocal()) { res.writeHead(401).end("unauthorized"); return; }
    let raw = ""; for await (const chunk of req) { raw += chunk; if (raw.length > 20000) break; }
    try { const result = updateLocalJob(localUpdate[1], JSON.parse(raw || "{}")); res.writeHead(result ? 200 : 404, { "Content-Type": "application/json" }).end(JSON.stringify(result || { error: "not_found" })); }
    catch (e) { res.writeHead(400, { "Content-Type": "application/json" }).end(JSON.stringify({ error: String(e.message || e) })); } return;
  }
  const apiStatus = /^\/api\/jobs\/([a-f0-9]+)$/.exec(new URL(req.url, BASE).pathname);
  if (apiStatus && req.method === "GET") {
    const job = getJob(apiStatus[1]);
    res.writeHead(job ? 200 : 404, { "Content-Type": "application/json" }).end(JSON.stringify(job || { error: "not_found" })); return;
  }
  if (req.url === "/api/jobs" && req.method === "GET") {
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ jobs: listJobs(100) })); return;
  }
  if (req.url === "/api/diagnostics" && req.method === "GET") {
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(diagnostics())); return;
  }
  const bundleMatch = /^\/api\/jobs\/([a-f0-9]+)\/render-bundle$/.exec(new URL(req.url, BASE).pathname);
  if (bundleMatch && req.method === "GET") {
    const bundle = renderBundle(bundleMatch[1]);
    res.writeHead(bundle ? 200 : 404, { "Content-Type": "application/json" }).end(JSON.stringify(bundle || { error: "not_found" })); return;
  }
  if (req.url === "/" || req.url === "/health") { res.writeHead(200, { "Content-Type": "text/plain" }).end("ok"); return; }
  if (!req.url.startsWith("/mcp")) { res.writeHead(404).end(); return; }
  const server = makeServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => { transport.close(); server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res);
 }).listen(PORT, () => console.log("MCP v3.1.0 on :" + PORT + "/mcp, public base " + BASE));
