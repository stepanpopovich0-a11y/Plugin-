# Test report — ClaudeAnimationPlugin v3.1.2

Date: 2026-12-14

## Passed in this build environment

- `npm run check`: JavaScript syntax checks passed for server, renderer, storyboard, local worker, and standalone render script.
- `npm test`: 13 tests passed, 0 failed.
- Existing storyboard validation tests passed.
- LOCAL queue isolation and retry behavior tests passed.
- Renderer integrity test confirms `renderer.cjs` remains byte-identical to the preserved v2.3.0 source.
- ZIP integrity check passed.

## Export behavior

- `export_animation_code` returns the unrendered animation project as code and encoded resource data: `animation.json`, `renderer.cjs`, `storyboard.mjs`, `render-project.mjs`, `package.json`, and compressed Base64 font asset.
- Export does not invoke `make_video`, does not start rendering, and does not create an MP4.

## Not verified here

- A real MP4 render using a generated storyboard was not run in this validation pass.
- Actual export response size/transport limits depend on the MCP host and were not integration-tested against the deployed plugin service.
- Rendering still requires a compatible Node.js environment with the declared dependencies; this archive does not make ChatGPT's chat runtime a persistent Node.js/FFmpeg worker.

## Release status

The source export and syntax/test suite are verified. End-to-end MP4 generation from a real exported project remains to be tested separately.
