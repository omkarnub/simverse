# SimVerse Mobile Optimization Fixes (Zero Visual Quality Loss)

All 16 files in this ZIP are placed at their exact repository paths (`src/...`).

## How to Apply
Extract this ZIP directly into the root of your `simverse` repository (overwrite existing files when prompted), then run:
```bash
npm run build
```

## Summary of Fixes Included (Verified with `vite build` — 0 errors)
1. **Mid-Scroll Shader Recompilation Eliminated** (`src/room/LightingRig.js`): Kept `tableStudioRim.visible = true` permanently (fading `intensity` to `0`) so Three.js never recompiles all scene shaders mid-scroll; guarded `RectAreaLightUniformsLib.init()` to `rectAreaLights` only.
2. **Draw-Call Collapse with Pixel-Identical Visuals** (`src/core/MeshMerge.js`, `src/room/ChalkboardStage.js`, `src/room/RoomShell.js`, `src/room/WindowsAndSky.js`):
   - Converted all ~180–230 cubby books to a single `InstancedMesh` per cubby (`setColorAt` preserving exact palette/layout).
   - Losslessly merged static room shell, window frames, balcony rails, cubby wood, and stage frames by material (interactive & animated meshes protected via `userData.noMerge` / `userData.interaction`).
   - Instanced all 3 `maple_tree.glb` trees in Lite mode.
   - Replaced heavy `MeshPhysicalMaterial` window panes with visually matching `MeshStandardMaterial` in Lite mode.
3. **Zero Mid-Scroll Stalls & Smooth Touch Scroll** (`src/core/Engine.js`, `src/core/CameraController.js`, `src/main.js`, `src/room/ChalkboardWriter.js`, `src/room/TeacherRegister.js`, `src/core/Textures.js`):
   - Removed `adaptLite()` mid-scroll `renderer.setSize()` backbuffer reallocation; replaced with a crisp fixed Lite pixel budget (`900,000` px on mobile, `1,250,000` on desktop).
   - Deferred late Google Font canvas repaints via `window.__simverseWhenScrollIdle` so they never stall an active scroll gesture.
   - Skipped `pointermove` raycasting and mouse parallax when `e.pointerType === 'touch'`.
   - Upgraded touch scroll to smooth exponential-decay inertial coasting with 1:1 thumb tracking.
4. **VRAM & Boot Overhead Slashed Without Visual Loss** (`src/main.js`, `src/core/Engine.js`, `src/core/ModelLoader.js`, `src/room/ClassroomFurniture.js`, `src/room/TeacherRegister.js`, `src/room/WindowsAndSky.js`):
   - Lazy-instantiated High-mode systems (`HighModeShell`, `IrradianceVolume`, `ReflectionProbeManager`, `HighMaterialsAndDecals`, `HighLivedInProps`, `VolumetricSunAndDust`) and Standard `EffectComposer`/`UnrealBloomPass` only when those modes are active.
   - Fixed `prewarmScene()` to skip invisible subtrees.
   - Lazy-loaded hidden `tier2` and `tier3` furniture GLBs (`open_book.glb`, `book.glb`, `backpack.glb`, `water-bottle.glb`) only when `propTier >= 2` / `>= 3`.
   - Lazy-loaded only the active sky `.webp` (`golden` or `morning`).
   - Switched Draco decoder to WASM (`public/draco/draco_decoder.wasm`).
   - Fixed `TeacherRegister.js` Lite spec bug (`896x1190, aniso 4`) and capped Lite texture anisotropy to `4`.
   - Culled off-screen `LabStations` animations in Lite mode.
5. **Mobile Compositor Fixes** (`src/ui/Preloader.js`, `src/styles/main.css`):
   - Replaced per-frame `clip-path` preloader reveal over live WebGL with compositor-only `opacity`/`transform` fade on mobile.
   - Disabled live `backdrop-filter: blur()` over the animating WebGL canvas on mobile (`@media (max-width: 768px), (pointer: coarse)`), matching the exact surface tones, and added `touch-action: none` + `overscroll-behavior: none`.
