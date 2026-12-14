# Animation renderer for ChatGPT

An MCP app (ChatGPT "plugins" are now Apps built on MCP). It adds one tool,
`render_animation`, which draws SVG/HTML animations inline in the chat.

## Run
    npm install
    npm start                      # http://localhost:8787/mcp
    npx cloudflared tunnel --url http://localhost:8787   # public HTTPS URL

## Connect
ChatGPT → Settings → Apps → Developer mode → Create app → URL `https://<tunnel>/mcp`.

## Make it behave like Claude (paste into Custom Instructions)
When an explanation has structure in space, time or flow (how X works, comparisons,
algorithms, systems), write one sentence of intro, call `render_animation` with
self-contained SVG (SMIL/CSS animation, 2-6 s loop) or small HTML+JS, transparent
background, `currentColor` for strokes/text, a viewBox, no external resources.
Then explain it in 2-3 short paragraphs. Skip it for simple factual answers.

## Notes
- The animation runs in a sandboxed iframe (`allow-scripts` only).
- Not tested against ChatGPT itself; the exact host bridge can change, so if the
  widget stays blank, check the current Apps SDK docs for `ui/notifications/tool-result`.
