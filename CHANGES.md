# SimVerse Mobile 60fps & Hero-to-Chalkboard Fix Pack (v2)

Extract directly into your `simverse` repo root (overwrite existing files) and run `npm run build`.

## What v2 Fixes on Top of v1
1. **Hero -> Chalkboard Stutter Fixed (Both Desktop & Mobile)**:
   - `Engine.prewarmScene()` + `main.js`: Explicitly pre-uploads `ChalkboardWriter.artTexture` (2048x1024) and `revealTexture` (1024x512) and renders warm-up frames with `uChalkProgress = 0.5` before resetting to `0.0`. Eliminates the exact first-scroll GPU texture upload & mipmap hitch at `railProgress = 0.006`.
   - `LabStations.js`: Protected all 18 moving apparatus parts (`userData.noMerge = true`) and merged all ~160+ static lab meshes across all 9 desks (~180 -> ~28 draw calls in Hero->Chalkboard view, pixel-identical visuals).
   - `Preloader.js` + `main.css`: Fixed `heroStage.style.willChange = 'auto'` and removed static `will-change: clip-path` on `.hero-stage` (which previously kept a permanent full-screen compositor clip layer over WebGL forever).
2. **True 60fps on Mobile (Crisp Visuals Preserved)**:
   - `Engine.js`: Mobile Lite disables 4x MSAA tile resolve (`antialias: false`) and renders at a crisp fixed DPR (`maxDpr: 1.35`, `650,000` pixel budget) with `ACESFilmicToneMapping` (~3x lower GPU fragment/tile cost while staying sharp on phone screens; desktop keeps `antialias: true` + `AgXToneMapping` untouched).
   - `RoomShell.js`: Mobile Lite skips `bumpMap` (`dFdx`/`dFdy`) on walls/floor/ceiling while keeping full crisp diffuse textures.
   - `ChalkboardStage.js`: Replaces the 23,976-triangle, 8-draw-call `pen-holder.glb` in Lite with a clean 160-triangle procedural wooden cup + 3 pens.
   - `LightingRig.js`: Keeps `tableStudioRim.visible = false` permanently in Lite (1 fewer PointLight per pixel, 0 shader recompiles).
   - `main.css`: Hides the full-screen fixed `.hero-stage::after` alpha-blended gradient pass on mobile.
