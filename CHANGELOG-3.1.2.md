# 3.1.2 — Full unrendered project source export

- Expanded `export_animation_code` to return the complete unrendered animation project as code.
- Export includes `animation.json`, `renderer.cjs`, `storyboard.mjs`, `render-project.mjs`, `package.json`, and the bundled font encoded as Base64.
- Added a standalone render script for later MP4 creation outside the plugin.
- Updated workflow instructions to require displaying every exported file and asset as code.
- Export does not execute rendering and does not create MP4.
