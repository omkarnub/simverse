# SimVerse Mobile 60fps + GSAP Soft-Smooth Scroll Pack (v3)

Extract directly into your `simverse` repo root (overwrite existing files) and run `npm run build`.
Includes all v1 + v2 60fps performance fixes PLUS the v3 GSAP normalized chapter-scroll upgrade.

## What v3 Fixes in `src/core/CameraController.js`
- **Why it previously felt either too heavy (10 swipes) OR too sensitive (skipping 1-2 sections)**: `CINEMA_STOPS` has uneven rail `t` gaps — `board -> register` is `0.17` while `table 01 -> table 02` is only `0.05` (3.4x smaller). Fixed-`t` scrolling always under-scrolled wide sections and over-scrolled table sections.
- **Normalized Chapter-Space Scroll (`u` in `0..13`)**: Every single section transition (`hero -> aisle -> board -> register -> tables 01..09 -> finale`) now takes the exact same comfortable gesture effort (~40% screen swipe on mobile, ~1 normal scroll gesture on desktop).
- **Hard +/-1 Section Cap Per Gesture**: Even a fast flick or hard trackpad scroll can NEVER skip 2 sections at once.
- **GSAP `power3.out` Velvet Settle + Soft Damping**: Releasing a gentle swipe (`>= 16%` drag or light flick) or pausing the wheel smoothly GSAP-glides into the exact next/previous section with soft exponential damping (`5.4`), and is 100% interruptible the instant you touch or scroll again.
