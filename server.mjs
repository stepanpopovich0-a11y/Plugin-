// ChatGPT app (MCP Apps) that renders model-written SVG/HTML animations inline.
import http from "node:http";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

const TEMPLATE_URI = "ui://widget/animation.html";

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
function wrap(code, kind){
  const base = '<style>:root{color-scheme:light dark}html,body{margin:0;height:100%;background:transparent;color:CanvasText;font-family:system-ui,sans-serif}svg{width:100%;height:auto;display:block}</style>';
  const body = kind === "svg" ? code : code;
  return '<!doctype html><meta charset="utf-8">' + base + body;
}
function render(d){
  if(!d || !d.code) return;
  last = d;
  t.textContent = d.title || "";
  f.style.height = (d.height || 360) + "px";
  f.srcdoc = wrap(d.code, d.kind);
}
document.getElementById("r").onclick = () => last && (f.srcdoc = f.srcdoc);

// MCP Apps bridge: JSON-RPC 2.0 over postMessage.
window.addEventListener("message", (e) => {
  const m = e.data;
  if (m && m.jsonrpc === "2.0" && m.method === "ui/notifications/tool-result") {
    render((m.params || {}).structuredContent);
  }
});
parent.postMessage({jsonrpc:"2.0",id:1,method:"ui/initialize",params:{
  appInfo:{name:"animation-renderer",version:"1.0.0"},appCapabilities:{},protocolVersion:"2025-06-18"}}, "*");
parent.postMessage({jsonrpc:"2.0",method:"ui/notifications/initialized",params:{}}, "*");
// Apps SDK fallback.
if (window.openai && window.openai.toolOutput) render(window.openai.toolOutput);
</script></body></html>`;

function makeServer() {
  const server = new McpServer({ name: "animation-renderer", version: "1.0.0" });

  server.registerResource("animation-widget", TEMPLATE_URI, {}, async () => ({
    contents: [{
      uri: TEMPLATE_URI,
      mimeType: "text/html;profile=mcp-app",
      text: widgetHtml,
      _meta: { ui: { prefersBorder: true } },
    }],
  }));

  server.registerTool(
    "render_animation",
    {
      title: "Render animation",
      description:
        "Show an inline animated or interactive visual (diagram, chart, process, physics demo, " +
        "explainer). Pass ready-to-run SVG (with SMIL or CSS animations) or an HTML fragment with " +
        "<style>/<script>. Self-contained only: no external URLs. Use transparent background, " +
        "currentColor/CSS variables for colors so it works in light and dark mode. Prefer loops " +
        "of 2-6 seconds. Call after a one-sentence intro; explain it in text afterwards.",
      inputSchema: {
        title: z.string().describe("Short title shown above the animation"),
        kind: z.enum(["svg", "html"]).describe("Type of code"),
        code: z.string().describe("Complete SVG markup or HTML fragment"),
        height: z.number().int().min(120).max(900).default(360).describe("Height in px"),
      },
      _meta: {
        ui: { resourceUri: TEMPLATE_URI },
        "openai/outputTemplate": TEMPLATE_URI,
      },
    },
    async ({ title, kind, code, height }) => ({
      content: [{ type: "text", text: `Rendered animation: ${title}` }],
      structuredContent: { title, kind, code, height },
    })
  );
  return server;
}

http.createServer(async (req, res) => {
  if (!req.url.startsWith("/mcp")) { res.writeHead(404).end(); return; }
  const server = makeServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => { transport.close(); server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res);
}).listen(process.env.PORT || 8787, () => console.log("MCP on :" + (process.env.PORT || 8787) + "/mcp"));
