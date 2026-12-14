# Test report — ClaudeAnimationPlugin v3.0.0 candidate

Date: 2026-12-14

## Passed in this build environment

- `node --check` passed for `server.mjs`, `video.mjs`, `storyboard.mjs`, `renderer.cjs` and test modules.
- `node --test`: 11 tests passed, 0 failed.
- Existing storyboard validation tests passed.
- New persistence test confirmed the job JSON and original storyboard are written before rendering starts.
- New integrity test confirmed `renderer.cjs` is byte-identical to the v2.3.0 source:
  `fdce842877fefe690c7d8d684f0d5b3d6910b0d06fbe056644dced5d3edef784`.
- ZIP integrity check passed (`testzip` returned no corrupt entry); archive contains the declared v3.0.0 package manifest and original font asset.

## Not verified here

- `npm install` did not complete in the available execution environment (registry/dependency installation timed out). Consequently the MCP server could not be started here with its actual dependencies.
- No real Canvas frame render or FFmpeg MP4 was generated in this environment.
- MP4 playback, exact metadata, S3 upload/readback, and availability after a real Render.com restart were not tested.
- External fallback worker was not deployed or exercised. ChatGPT does not gain a Node.js/FFmpeg runtime merely from this MCP integration; the archive exports a render bundle for a compatible worker, but automatic worker orchestration remains deployment work.

## Release status

This is a v3.0.0 implementation candidate ZIP, not a fully production-verified release. Do not mark the requested final acceptance criteria as passed until dependencies install, a real MP4 is generated and decoded, and persistent storage/restart recovery are exercised on the target host.
