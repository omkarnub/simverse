# SimVerse — Modular 3D Engineering Mechanics Classroom (Step 1)

A modular Vite + Three.js rebuild of the SimVerse virtual classroom featuring an anime-sunlit realistic classroom aesthetic, 22 Draco-compressed `.glb` models, 3 live graphics modes (**Lite / Standard / High**), and a redirect-first lab registry ready for future embedding.

## Run Locally

```bash
npm install
npm run dev
```

Your browser will open automatically at `http://localhost:5173`.

## Build for Production / Deploy to Vercel

```bash
npm run build
```

Push to GitHub and import into Vercel — it detects Vite automatically.

## Controls & Features
- **Graphics Modes (Top Right):** Switch live between **Lite**, **Standard**, and **High**.
- **Lighting Toggle (Top Right or click the Wall Clock):** Switch between **Morning** daylight and **Golden Hour** sunset.
- **Camera Views (Bottom Bar):** Smooth ease-out glides between **Entrance**, **Teacher Desk**, **Lab Counter**, **Chalkboard**, and **Free Explore** (drag to orbit, scroll to zoom, right-drag to pan).
- **All Labs Drawer (Top Right) & Sunlit Lab Counter Plaques:** Preview each Engineering Mechanics simulation and launch it cleanly (`redirect` mode now, ready to switch to `embed` later in `src/config/sims.js`).

## Folder Structure
- `public/models/` — All 22 Draco-compressed classroom `.glb` models
- `public/draco/` — Local Draco decoder (works offline with zero CDN dependency)
- `src/config/` — `quality.js` (3 graphics modes), `lighting.js` (Morning / Golden Hour), `sims.js` (Lab registry)
- `src/core/` — `Engine.js`, `ModelLoader.js` (auto-scaling & floor-snap), `Textures.js`, `CameraController.js`
- `src/room/` — `RoomShell.js`, `WindowsAndSky.js`, `ChalkboardStage.js`, `LightingRig.js`, `ClassroomFurniture.js`
- `src/labs/` — `LabStations.js` (sunlit window-side counter stations)
- `src/ui/` — `Hud.js` (minimal HUD, quality switcher, lab preview & directory drawer)
