# SimVerse High-Mode — Gate 3 Cycles GI Bake Pipeline (`v3`)

One-click Blender 4.2+ / 5.x Cycles OptiX pipeline that generates **Indirect-Only 32-bit HDR Global Illumination**, **Prop-Occluded Contact AO**, a **24-Point 3D Spherical Harmonics Irradiance Volume**, and **6 Multi-Zone Reflection Probes** for SimVerse **High** mode (Lite and Standard are never affected).

## Prerequisites
- **Blender 4.2+ or 5.x** (tested for Blender 5.3.1 at `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`) with an OptiX / CUDA / Metal GPU.
- Gate 2 outdoor HDRIs already present in `public/high/`:
  - `public/high/sky_golden_2k.hdr`
  - `public/high/sky_morning_2k.hdr`

## One-Click Run (Windows)
1. Double-click **`RUN_BLENDER_BAKE.bat`** in the project root (or run from terminal):
   ```bat
   "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --python bake_simverse_high.py
   ```
2. On an **RTX 5050 (OptiX)**, the full 512-sample bake finishes in **~3–5 minutes**.
3. The script automatically validates every file (size + `NaN`/`Inf` clamp ≤ `48.0`), writes `gi_v3_manifest.json`, and copies all 12 runtime assets into `public/high/`.
4. Hard-refresh SimVerse (`Ctrl + Shift + R`) and select **High** mode.

## Generated Runtime Assets (`public/high/`)
| File | Spec | Purpose |
|---|---|---|
| `classroom_shell_v3.glb` | Draco GLB, UV0 + clean UV2 (`island_margin=0.015`) | Matte classroom shell (floor, stage, walls, ceiling, beams) |
| `lightmap_shell_golden_v3.hdr` | 2K 32-bit HDR, 512 samples, Indirect-Only | Golden Afternoon multi-bounce GI (zero ceiling stripes) |
| `lightmap_shell_morning_v3.hdr` | 2K 32-bit HDR, 512 samples, Indirect-Only | Clear Morning multi-bounce GI |
| `ao_shell_v3.png` | 2K PNG, 128 samples | Floor/wall contact occlusion under all 16 desks, chairs, podium & cubbies |
| `irradiance_probes_v3.json` | 3×2×4 = 24 L2 SH probes × 2 modes | Spatially-varying coloured room bounce for small/movable props |
| `probe_{front,window,back}_{golden,morning}_v3.hdr` | 6× 512×256 32-bit HDR | Camera-aware multi-zone interior reflection probes |
| `gi_v3_manifest.json` | JSON manifest | Activates v3 Cycles GI in `HighModeShell.js` (ignores legacy v2 files) |

## Verification
- Open DevTools Console in **High** mode — you should see **zero** Gate 3 fallback warnings.
- Run `window.__simverseDebug.getStats()` in Console and confirm:
  - `hasBakedGi: true`
  - `hasBakedSH: true`
  - `hasBakedProbes: true`
  - `activeProbeZone` updates (`front` / `window` / `back`) as you move around the room.
