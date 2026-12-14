# 3.1.1 — Export source only

- Added `export_animation_code`, returning the complete storyboard JSON and renderer source.
- Updated the built-in workflow to stop after source export.
- Explicitly instructs the assistant not to call `make_video` during the normal animation workflow.
- Existing renderer source and legacy render tools are preserved for backwards compatibility; source export itself performs no rendering.
