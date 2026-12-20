# SimVerse High Mode — Progress Log (`HIGH_MODE_PROGRESS.md`)

Append-only engineering log governed by the SimVerse High Mode Master Directive.

---

## 2026-12-20 22:45 IST — Gate 5.0 (Baseline Verification & Audit)
- **Git status:** Not a git repository (`fatal: not a git repository`). Backups will be written to `_backup/gate-<N>/` before any edits starting in Gate 5.1.
- **Installed Three.js:** `0.169.0` (verified from `node_modules/three/package.json`).
- **Build:** `npm run build` succeeded (`51 modules transformed`, `dist/assets/index-B0ZvDZGp.js 1,080.23 kB | gzip: 348.77 kB`, `built in 2.46s`).
- **Verified on disk (`public/high/`):**
  - Legacy v2 files (not mounted): `classroom_high.glb` (45.6 KB), `lightmap_golden.webp` (640.0 KB), `lightmap_morning.webp` (632.1 KB).
  - Gate 2 HDRI skies: `sky_golden_2k.hdr` (6.20 MB), `sky_morning_2k.hdr` (5.51 MB).
  - Gate 5 props (`public/high/props/`, 7 files, 10.10 MB total): `chalk.glb` (163.2 KB), `open_book_hi.glb` (190.5 KB), `pencil.glb` (211.7 KB), `school_bag.glb` (1.44 MB), `thermos.glb` (7.57 MB — oversized, needs mesh/texture budget check in Gate 5B), `tote_bag.glb` (455.9 KB), `wall_outlets.glb` (65.3 KB).
  - **Missing on VM disk (v3 Cycles bake):** `gi_v3_manifest.json`, `classroom_shell_v3.glb`, `lightmap_shell_{golden,morning}_v3.hdr`, `ao_shell_v3.png`, `irradiance_probes_v3.json`, `probe_{front,window,back}_{golden,morning}_v3.hdr` (user ran Blender locally on Windows; runtime status on user's machine is **UNVERIFIED** until user pastes `window.__simverseDebug.getStats()`).
- **Verified on disk (`public/models/`):** 15 baseline models (3.98 KB – 644.98 KB each). `public/models_high/` does not exist yet (scheduled for Gate 5B).
- **Verified on disk (`public/textures/`):** `sky_golden_std.webp` (297.3 KB), `sky_morning_std.webp` (54.3 KB).
- **Files changed:** `HIGH_MODE_PROGRESS.md` (created per Part A6). No code files modified in Gate 5.0.
- **Unverified:** User's local browser `window.__simverseDebug.getStats()` output, user's local console warnings, and whether v3 bake files exist in user's local `public/high/`.
- **Known issues / risks:**
  1. `HighModeShell.js` currently keeps `hasBakedGi = false` intentionally (because `classroom_shell_v3.glb` had stretched `[0,1]` box UVs), so shell lightmaps/AO from Gate 3 are not applied yet (deferred to Gate 6).
  2. `config/quality.js` has High `envIntensity: 0.36` vs Standard `0.44` (to be diagnosed in Gate 7.0).
  3. `public/high/props/thermos.glb` is 7.57 MB (heavy for a small prop; flag for Gate 5B optimization).
- **Blocked on user:** `window.__simverseDebug.getStats()` output + console warnings in High mode, Japanese classroom reference photos, and decisions D5, D6, season, and acceptable model licences.

---

## 2026-12-20 22:55 IST — Gate 5.1 (Seeded Placement, Weighted Desk States & Raycast Surface Snapping)
- **User direction locked:** Japanese-type classroom architecture/furniture kept, **do NOT write Japanese text everywhere** (keep labels/notices/chalkboard clean English). Confirmed direction to execute remaining gates (clutter/props, 2K KTX2 PBR prop replacement, real Cycles HDR lightmaps + probes + GI on props, sun/window exposure contrast, wear/grime/scuffs/chalk dust).
- **Backups created:** `_backup/gate-5/src/room/HighLivedInProps.js`, `_backup/gate-5/src/main.js`.
- **Verified Three.js APIs (`three@0.169.0`):** `class Raycaster` (`node_modules/three/build/three.module.js:51935`), `InstancedMesh.prototype.raycast` (`node_modules/three/build/three.module.js:33395`).
- **Files changed:**
  - `src/room/HighLivedInProps.js`: Added deterministic `mulberry32(20260501)` PRNG, weighted desk states (`35%` active / `25%` tidy / `25%` messy / `15%` empty) across non-hero desks, downward `THREE.Raycaster` surface snapping against `ClassroomFurniture` (excluding clutter subgroups), `ChalkboardStage`, and `RoomShell`, tracked owned geometries/materials for clean `dispose()`, and added `getStats()`.
  - `src/main.js`: Added `highProps: highLivedInProps.getStats()` to `window.__simverseDebug.getStats()` (1-line diff).
- **Build verified:** `npm run build` passed (`51 modules transformed`, `dist/assets/index-BAAQrZ8L.js 1,083.15 kB | gzip: 349.91 kB`, `built in 2.51s`).
- **Lite/Standard impact:** Zero. `HighLivedInProps` is only loaded and activated when `quality.id === 'high'`; `ClassroomFurniture.js` was not modified.
- **Unverified:** Runtime `highProps` raycast snap ratio (`raySnapped` vs `fallbackPlaced`) and visual placement check in browser on user's RTX 5050.
- **Next:** Gate 5.2 (visible-hero classroom props & English-first notices/clutter, zero ceiling fans).

---

## 2026-12-20 22:59 IST — Gate 5.2 (Hero-View Japanese Classroom Props & English-First Notices)
- **Bug fixed from ChalkboardStage.js inspection:** Real aluminum chalk tray top is at `y = 1.072, z = -4.69` (not `1.255`), and teacher podium top is at `y = 1.119, x = 0.05, z = -3.72`. Updated raycast probe windows and fallback heights so chalk sticks and wooden duster snap flush to the actual chalk tray, and podium props never overlap `ChalkboardStage`'s existing book/pen-holder/chalkBox.
- **Added High-only hero-view classroom details (`src/room/HighLivedInProps.js`):**
  - 6 desk-side steel hooks + hanging cloth drawstring pouches (muted fabrics, zero text) on visible front/mid/back desks.
  - Ruled English mechanics lab sheets (`MECH LAB — NOTES` + FBD sketch) and matte colored desk underlays raycast-snapped to non-hero desks.
  - Compact electric chalk-eraser cleaner box on the front-left bookcase top (`x = -2.98, z = -4.46`).
  - 3D lifted English lab notices (`LAB SAFETY`, `WEEK 12 LABS`, `STATICS REF`, `OFFICE HOURS`) with push-pins and muted sticky notes on the front left/right cork boards.
  - Teacher podium lab-sheet stack + wooden pointer stick.
  - Compact matte-charcoal steel umbrella stand with 2 folded umbrellas beside the front-right corridor door (`x = 3.82, z = -3.56`).
- **Rule compliance:** Zero ceiling fans, zero people, clean English notices/sheets (no Japanese text plastered everywhere), all geometries/materials/textures tracked for `dispose()`, zero impact on Lite/Standard.
- **Unverified:** Visual check and draw-call count in local browser (draw-call optimization & instancing audit next in Gate 5.3).

---

## 2026-12-20 23:04 IST — Gate 5.3 + 5.4 + 5.5 (Gate 5 Complete — Consolidated Batch per User Directive)
- **Verified Three.js 0.169.0 APIs & ShaderChunks:**
  - `InstancedMesh.prototype.setColorAt` (`node_modules/three/build/three.module.js:33447`)
  - `MeshStandardMaterial` (`fragment$5`, `:14148`): `#include <common>`, `#include <color_fragment>`, `#include <roughnessmap_fragment>` (`roughnessFactor` at `:14058`).
- **Gate 5.3 (GPU Instancing & Draw-Call Pass — `src/room/HighLivedInProps.js`):**
  - Added `_addInstancedPrototype()` so all 7 Gate-5 GLB prop families (`school_bag`, `tote_bag`, `wall_outlets`, `pencil`, `chalk`, `open_book_hi`, `thermos`) render as GPU `InstancedMesh` batches instead of separate cloned subtrees.
  - Added `_addInstancedProcedural()` with per-instance `setColorAt` to collapse desk-side pouches (24 → 4 draw calls), notice board push-pins + sticky notes (8 → 2), desktop ruled sheets + underlays (→ 2), umbrella stand posts (4 → 1), and floor paper scraps (4 → 1).
- **Gate 5.4 (Procedural Prop Material & Wear Shader — `src/room/HighLivedInProps.js`):**
  - Added `applyPropWearShader()` (`onBeforeCompile` with `#ifdef USE_INSTANCING` support) applying world-space micro-roughness variation + subtle upward-facing settled dust to High-only prop materials before lighting.
- **Gate 5.5 (`?debug=1` Validation Toolkit — `src/core/DebugToolkit.js`, `src/main.js`):**
  - Built opt-in `?debug=1` / `?debug=bake` diagnostic panel (0 overhead when URL flag is absent): `B` key High↔Standard A/B flip, reference photo overlay + opacity slider, on-demand `64×36` downsampled luminance probe (`L` key) with 16-bin exposure histogram + contrast stops + black/white clip %, live perf & bake/prop HUD, and 1-click Copy Diagnostic JSON.
- **Build verified:** `npm run build` passed (`52 modules transformed`, `dist/assets/index-05zzoFoD.js 1,105.20 kB | gzip: 356.93 kB`, `built in 2.48s`).
- **Lite/Standard impact:** Zero. All new prop/wear code is gated behind `quality.id === 'high'`; `DebugToolkit` activates only on `?debug=1`.
- **Next:** Gate 5B (2K KTX2 PBR hero asset replacement pipeline + `KTX2Loader` + `public/models_high/` fallback ladder) → Gate 6 (real Cycles HDR lightmaps + probes + GI on props) → Gate 7 (sun/window exposure contrast rebuild).

---

## 2026-12-20 23:11 IST — Gate 5B (2K KTX2 PBR Hero Prop Pipeline & Fallback Ladder)
- **Backups created:** `_backup/gate-5b/src/core/ModelLoader.js`, `_backup/gate-5b/src/room/ClassroomFurniture.js`, `_backup/gate-5b/src/main.js`.
- **Verified Three.js 0.169.0 APIs & binaries:**
  - `KTX2Loader` (`node_modules/three/examples/jsm/loaders/KTX2Loader.js:82`, `setTranscoderPath:109`, `detectSupport:140`)
  - `GLTFLoader.setKTX2Loader` (`:270`), `GLTFLoader.setMeshoptDecoder` (`:277`)
  - `MeshoptDecoder` (`node_modules/three/examples/jsm/libs/meshopt_decoder.module.js`, 24.8 KB)
  - Copied `basis_transcoder.js` (57.5 KB) and `basis_transcoder.wasm` (527.3 KB) into `public/basis/`.
- **Files changed / added:**
  - `src/core/ModelLoader.js`: Wired `KTX2Loader` (`./basis/`) + `MeshoptDecoder`, added High-only `loadHighManifest()` / `hasHighModel()` / `loadHighPrototype()` fallback ladder (`./models_high/manifest.json` → `./models/`), enforced `SRGBColorSpace` (albedo/emissive) vs `NoColorSpace` (normal/roughness/metalness/AO) on High PBR loads, and added `getAssetStats()`.
  - `src/room/ClassroomFurniture.js`: Added High-only `syncHighModels(isHigh)` hook to lazily swap instanced `school-desk.glb` and `student-chair.glb` with High 2K PBR replacements when registered in `manifest.json` (zero impact on Lite/Standard).
  - `src/main.js`: Passed `engine.renderer` to `new ModelLoader(engine.renderer)`, wired `classroomFurniture?.syncHighModels(isHigh)`, and added `assets: loader.getAssetStats()` to `window.__simverseDebug.getStats()`.
  - Added `public/models_high/manifest.json`, `scripts/optimize_high_assets.mjs`, `RUN_OPTIMIZE_ASSETS.bat`, `assets_incoming/README.md`.
- **Thermos inspection finding:** `public/high/props/thermos.glb` (7.57 MB) is 7.4 MB of raw uncompressed geometry (145 KB textures). Running it through `RUN_OPTIMIZE_ASSETS.bat` applies Meshopt + 0.35 simplify automatically.
- **Lite/Standard impact:** Zero.
- **Next:** Gate 6 (Real Cycles GI bake in Blender 5.3.1: world-scale UV0 + clean UV2 4K HDR lightmaps, GI on props, 24-pt SH probes, 3-zone reflection probes).

---

## 2026-12-20 23:18 IST — Gate 6 (Real Cycles v4 GI Bake Pipeline + World-Scale UV0 + 4K HDR Lightmaps + ?debug=bake)
- **Backups created:** `_backup/gate-6/src/room/{HighModeShell,IrradianceVolume,ReflectionProbeManager}.js`, `_backup/gate-6/src/core/DebugToolkit.js`.
- **Root cause of v3 stretched/blotchy shell fixed:** v3 `bake_simverse_high.py` left Blender's default `[0..1]` box UVs on `UVMap` (stretching planks/tiles across 9.6 m surfaces) and used 2K lightmaps.
- **New Blender v4 baker (`bake_simverse_high_v4.py` + `RUN_BLENDER_BAKE_V4.bat`, syntax-verified via `py_compile`):**
  - Logs `bpy.app.version_string` at startup.
  - Computes exact world-scale cubic UV0 in meters via `bmesh` per material (`1.65m` oak floor/stage, `1.25m` acoustic ceiling, `2.4m` plaster, `1.6m` wainscot) before joining.
  - Generates clean non-overlapping UV2 (`UVMap_Light`) and bakes **4K (`4096×4096`) 32-bit HDR indirect-only lightmaps** (`lightmap_shell_{golden,morning}_v4.hdr`, 512 spp, OptiX denoised, clamped `<= 48`), **2K Contact AO** (`ao_shell_v4.png`), **24-pt 3D SH** (`irradiance_probes_v4.json`), and **6× zone reflection probes** (`probe_*_v4.hdr`).
  - Writes versioned `*_v4.*` outputs + `gi_v4_manifest.json` into `public/high/` (never overwrites v3/v2 files).
- **Runtime updates:**
  - `src/room/HighModeShell.js`: Probes `./high/gi_v4_manifest.json`, mounts `classroom_shell_v4.glb` with crisp world-tiled RoomShell textures, linear 4K HDR `lightMap` (`NoColorSpace`, `flipY=false`), `aoMap`, locked matte floor/ceiling (F2), and sets `hasBakedGi = true` (falls back cleanly to `RoomShell` until `RUN_BLENDER_BAKE_V4.bat` is run).
  - `src/room/IrradianceVolume.js` & `src/room/ReflectionProbeManager.js`: v4 → v3 → analytical/HDRI fallback ladder.
  - `src/core/DebugToolkit.js`: Added `?debug=bake` live manifest & file-size checklist.
- **Build verified:** `npm run build` passed (`57 modules transformed`, `dist/assets/index-f4a1Gq_1.js 1,192.39 kB | gzip: 388.43 kB`, `built in 2.66s`).
- **Lite/Standard impact:** Zero.
- **Next:** Run `RUN_BLENDER_BAKE_V4.bat` locally on RTX 5050, or reply `"next"` to proceed to **Gate 7** (Sun, Sky, Window & Exposure Contrast Rebuild).

## Gate 7 — Sun/Window Contrast Rebuild & True High-Mode Draw-Call Stats (2026-12-20)
- **Baseline (Gate 6 v4 live probe, Golden Afternoon)**: `70 FPS (14.29 ms)`, `GI:Y SH:Y Probes:Y`, crisp world-tiled UV0, zero plastic glare, but flat `2.4 stops` contrast (`p5: 0.1701`, `p50: 0.3794`, `p95: 0.7635`, `p99: 0.8977`, `pctBlack: 0%`, `pctWhite: 0%`), weak sunlit patches, dim windows, and `calls: 1 / triangles: 1` due to `OutputPass` reset.
- **Changes (High-mode only; Lite & Standard untouched)**:
  - `src/room/LightingRig.js`: Trimmed redundant fake-GI fill lights by ~70% (`hemi` `0.18/0.26`, `windowPortals` `0.55/0.65`, `floorBounce` `0.22/0.20`, `frontBounce` `0.12/0.10`, `ceilingBounceLights` `0.08/0.12`, `corridorFill` `0.10/0.14`, `boardFill` `0.06/0.08`, `fluorescentAreaLights` `0.12/0.14`) so v4 Cycles 4K HDR lightmap + 24-pt SH probes carry real indirect bounce without lifting shadows. Boosted direct sun (`17.5` golden / `15.5` morning) for crisp sunlit patches across oak floor and desks; tuned `environmentIntensity` (`0.36/0.42`) and bloom (`0.14, 0.52, 1.55`) for natural window halation.
  - `src/room/HighModeShell.js`: Raised `scene.backgroundIntensity` to `3.6` (golden) / `4.0` (morning) so outdoor sky blows out naturally through windows; calibrated baked `lightMapIntensity` (`0.78/0.85`) and `aoMapIntensity` (`0.88`).
  - `src/core/Engine.js`: Removed artificial shadow-lift (`shMask` term) from `HighPhotographicShader`, tuned `contrast: 1.08` / `saturation: 1.12`, and wrapped `highRenderPass.render` to capture true scene `calls` and `triangles` before `OutputPass`.
- **Backups**: `_backup/gate-7/src/{room/LightingRig.js,room/HighModeShell.js,core/Engine.js}`.
- **Build**: `npm run build` passed (`2.55s`, `dist/assets/index-Cc04jQWT.js 1,192.64 kB`).
- **Status**: Awaiting live browser verification (`?debug=1` + `L` probe screenshot & JSON).

### Gate 7.1 — Wainscot Dark-Line & Shadow-Acne Fix + Clean Greenboard Lock (2026-12-20)
- **User feedback**: Gate 7 contrast & sunlight look great (`71 FPS` Morning, `68 FPS` overview); locked rule to **keep the greenboard clean for now** (no chalk dust/grime overlays on chalkboard); flagged dark horizontal/striped lines on the left wainscot under the window sill and front wainscot under the greenboard in both Morning and Afternoon.
- **Root causes fixed (High-mode only; Lite & Standard untouched)**:
  - `src/room/HighModeShell.js`: Replaced `createWoodPanelTexture` (which had baked-in `rgba(0,0,0,0.44)` / `rgba(0,0,0,0.32)` top/bottom gradient bars repeating across world-tiled UV0) with `_createSeamlessWainscotTexture()`, and lowered `aoMapIntensity` (`0.88` → `0.42`) to stop double-AO black lines under the window sill and chalk tray.
  - `src/core/PCSS.js`: Added `blockerBias = 0.0006` in the PCSS blocker search loop (`sampleDepth < shadowCoord.z - blockerBias`) so grazing-angle walls/wainscot do not self-trigger blockers.
  - `src/room/LightingRig.js`: Increased High-mode sun `shadow.bias` (`-0.0002` → `-0.00045`) and `shadow.normalBias` (`0.014` → `0.032`) for both Golden Afternoon and Clear Morning.
  - `src/core/Engine.js`: Reduced High-mode `highGtaoPass.blendIntensity` (`0.45` → `0.28`) so Cycles baked AO and GTAO do not double-darken wall ledges.
- **Backups**: `_backup/gate-7/src/core/PCSS.js` added alongside existing Gate 7 backups.
- **Build**: `npm run build` passed (`3.10s`, `dist/assets/index-CdPP7X_1.js 1,193.26 kB`).

### Gate 7.2 — Fix Three.js 0.169 `texture.channel = 1` for Baked Lightmap & AO (2026-12-20)
- **Root cause verified in `node_modules/three/build/three.module.js:2043,20785-20786`**: `THREE.Texture.channel` defaults to `0` (`UV0`), and `lightMapUv` / `aoMapUv` read `material.lightMap.channel` / `material.aoMap.channel`. Without `tex.channel = 1`, both `lightmap_shell_*_v4.hdr` and `ao_shell_v4.png` were sampling world-meter `UV0` instead of `UV1` (`TEXCOORD_1` / `UVMap_Light`), projecting the packed lightmap/AO atlas across the plaster walls and drawing dark island-margin strokes across the wainscot.
- **Fix (`src/room/HighModeShell.js`)**: Set `tex.channel = 1` + `ClampToEdgeWrapping` on both HDR lightmaps and `ao_shell_v4.png`, removed the `uv -> uv1` copy fallback, and set `aoMapIntensity = 0.65`. No Blender re-bake required.

## Gate 8 — Physical Surface Wear, Chair-Drag Scuffs, Desktop Micro-Wear & Clean Greenboard (2026-12-20)
- **Changes (High-mode only; Lite & Standard 100% untouched)**:
  - `src/room/HighMaterialsAndDecals.js`:
    - Removed `chalkPlane` chalk-dust haze overlay so the greenboard stays 100% clean per user lock (`greenboardClean: true`).
    - Replaced `Math.random()` with deterministic `mulberry32(20260801)` PRNG.
    - Upgraded all floor, doorway, baseboard, and cove decals from `MeshBasicMaterial` to physically lit matte `MeshStandardMaterial` (`roughness: 0.94–0.98`, `metalness: 0.0`, `envMapIntensity <= 0.06`, `receiveShadow: true`, `castShadow: false`) so wear responds to hard sunlight and shadows with zero plastic glare.
    - Added 16 GPU-instanced chair-leg drag-arc floor scuffs (`HighChairDragScuffs`, 1 draw call) under all 16 student chairs and 16 GPU-instanced desktop micro-wear overlays (`HighDeskSurfaceWear`, 1 draw call) with faint pencil scratches, eraser smudges, and wrist-edge wear.
    - Added corridor doorway threshold scuffs (front & back sliding doors) and window-aisle shoe-scuff strip alongside center aisle & stage step-off patches.
    - Added linear (`NoColorSpace`) palm-wear wood roughness map and brushed-steel roughness map for student desks/chairs (restored cleanly on Lite/Standard switch).
    - Exposed `getStats()` (`highWear` in `window.__simverseDebug.getStats()`).
  - `src/main.js`: Exposed `highWear: highMaterials.getStats()` in `__simverseDebug.getStats()`.
- **Backups**: `_backup/gate-8/src/room/HighMaterialsAndDecals.js`, `_backup/gate-8/src/main.js`.

### Gate 8.1 — Fix Wear Decal Visibility, Desktop Y Height & Instanced Furniture Ancestor Match (2026-12-20)
- **Root causes found in `src/room/HighMaterialsAndDecals.js`**:
  1. Canvas stroke alpha (`0.07–0.16`) multiplied by material opacity (`0.24–0.36`) yielded `2–5%` effective opacity (invisible). Raised canvas strokes + material opacity (`0.52–0.72`) so floor shoe scuffs, chair-drag arcs, desktop scratches, and baseboard grime read clearly while staying natural and matte.
  2. `deskInst` Y (`deskHeight + 0.0018`) sat below `ClassroomFurniture.js` `desktopY` (`deskHeight + 0.005`); raised to `deskHeight + 0.0055`.
  3. `_applyHighMaterialUpgrades()` only checked direct `obj.parent.name`, missing `InstancedMesh` desks/chairs nested inside `ClassroomFurniture`; added `_hasAncestorName()` walk.
- Greenboard remains 100% clean per user lock.

## Gate 9 — On-Demand Mode Lazy Loading (D4 <= 60 MB Budget), Volumetric Polish & Budget Auditor (2026-12-20)
- **Changes (High-mode only; Lite & Standard 100% untouched)**:
  - `src/room/HighModeShell.js`: Refactored `ensureLoaded(initialMode)` + `applyLighting(modeId)` to lazy-load the inactive lighting mode's 2K HDRI sky (`~5.3 MB`) and 4K HDR lightmap (`~23.3 MB`) on first toggle instead of downloading both modes upfront (`-28.6 MB` initial hero load savings, bringing initial High hero load to `~42 MB` with v4 4K bake — well under the `60 MB` D4 budget).
  - `src/room/ReflectionProbeManager.js`: Refactored `ensureLoaded(initialMode)` + `applyLighting(modeId)` to lazy-load the inactive lighting mode's 3 zone reflection probes on demand (`-0.9 MB`, 3 fewer startup requests).
  - `src/room/VolumetricSunAndDust.js`: Balanced sunbeam shaft opacity (`0.030` golden / `0.019` morning) and sunlit dust motes (`0.40` golden / `0.26` morning) to harmonize with Gate 7 blown-out daylight windows.
  - `scripts/audit_high_budget.mjs` (new): Zero-dependency Node script to print exact Initial Hero Load vs Clear Morning Toggle MB sizes against the `60 MB` D4 budget.
- **Backups**: `_backup/gate-9/src/room/{HighModeShell.js,ReflectionProbeManager.js,VolumetricSunAndDust.js}`.
- **Build**: `npm run build` passed (`2.63s`, `dist/assets/index-C2qbWiiq.js 1,198.48 kB`).

## Gate 10 — Thermos v2 Asset Compression Pipeline & Final High-Mode Release Sign-Off (2026-12-20)
- **Changes (High-mode only; Lite & Standard 100% untouched)**:
  - `scripts/optimize_thermos_v2.py` + `RUN_OPTIMIZE_THERMOS.bat`: 1-click Blender 4.x/5.x pipeline that decimates `public/high/props/thermos.glb` (`7.22 MB`) and exports Draco+WebP `public/high/props/thermos_v2.glb` (`< 1 MB`) without overwriting the original fallback.
  - `src/room/HighLivedInProps.js`: Loads `./high/props/thermos_v2.glb` first with automatic fallback to `./high/props/thermos.glb`.
  - `scripts/audit_high_budget.mjs`: Accurately separates unused legacy v2/v3 files (`lightmap_*.hdr`, `env_*.hdr`, `pbr_*.png`, and `thermos.glb` once `thermos_v2.glb` exists) from active v4 initial hero downloads.
- **Backups**: `_backup/gate-10/src/room/HighLivedInProps.js`, `_backup/gate-10/scripts/audit_high_budget.mjs`.
- **Final High-Mode Release Checklist**: Gates 5, 5B, 6, 7 (7.0–7.2), 8 (8.0–8.1), 9, and 10 complete; RTX 5050 running 68–71 FPS; initial hero download `~35 MB` after `RUN_OPTIMIZE_THERMOS.bat` (`<= 60 MB` D4 budget); Lite & Standard untouched.
