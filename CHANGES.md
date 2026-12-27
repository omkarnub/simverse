# SimVerse — Ambient Audio Switch + Clean Local Sim Config

Drop these 4 files into your repository root (preserving paths) and rebuild (`npm run build`).

## What Changed

1. **Removed all external simulation URLs (`src/config/sims.js`)**
   - Cleared the 3 Vercel links (`polygon-forces`, `friction`, `restitution`) so all 9 stations are cleanly set to `status: 'upcoming'`, `launchMode: 'embed'`, `url: null`.
   - Ready for single-directory local embedding (`./sims/<id>/index.html`).

2. **Upgraded Classroom Soundscape (`src/core/AmbientAudio.js`)**
   - Two independent 8-second stereo decorrelated pink-noise loops with 0.35s equal-power cosine crossfades at the seam (zero loop clicks, zero comb filtering).
   - Warm sunlit classroom room tone (`165 Hz` LPF) + directional left-window breeze (`-0.42` pan, dual-stage bandpass + softener) synced to gust strength.
   - Subtle afternoon harmonic air (`C3 + G3` through `280 Hz` LPF, slow `0.08 Hz` breathing LFO).
   - Realistic front-right (`+0.24` pan) wooden wall-clock tick-tock (damped noise impulse + wooden body resonance, replacing the old triangle-wave beep).
   - Master `2600 Hz` warmth rolloff for phone speakers, click-free `0.75s` fade-in / `0.45s` fade-out, proper mobile `AudioContext.resume()`, and 0% CPU when Off.

3. **Added Sound Toggle in Frosted Glass Menu (`index.html`, `src/main.js`)**
   - Added a `Sound: On / Off` segmented toggle right under `Graphics` inside `.top-menu` (`#sound-on-btn`, `#sound-off-btn`).
   - Wired `.gfx-btn[data-sound]` to `ambientAudio.setEnabled(...)` with active state and `aria-pressed` sync.
   - Left "Rate our project" and all other UI/graphics settings untouched.
