/**
 * Gate 5.5 (Master Directive Part E-2): Opt-in Validation & Diagnostic Toolkit.
 *
 * Activates ONLY when `?debug=1` or `?debug=bake` is present in the URL.
 * Zero runtime overhead and zero DOM footprint during normal usage or in Lite/Standard.
 *
 * Features:
 *  - Press `B` for instant High <-> Standard A/B flip (same camera & lighting)
 *  - Reference photo overlay with file picker and 0-100% opacity slider
 *  - On-demand 64x36 downsampled luminance probe (`L` key or button) + 16-bin exposure histogram
 *  - Live perf & bake/prop status HUD + 1-click Copy Diagnostic JSON
 */
export function isDebugUrlEnabled() {
  try {
    const params = new URLSearchParams(window.location.search);
    const val = params.get('debug');
    return val === '1' || val === 'true' || val === 'bake';
  } catch {
    return false;
  }
}

export class DebugToolkit {
  constructor({ canvas, engine, getQuality, setQuality, getLighting, getStats }) {
    this.canvas = canvas;
    this.engine = engine;
    this.getQuality = getQuality;
    this.setQuality = setQuality;
    this.getLighting = getLighting;
    this.getStats = getStats;

    this.lastProbe = null;
    this.lastFps = 0;
    this.lastFrameMs = 0;
    this._overlayUrl = null;
    this._probeCanvas = document.createElement('canvas');
    this._probeCanvas.width = 64;
    this._probeCanvas.height = 36;
    this._probeCtx = this._probeCanvas.getContext('2d', { willReadFrequently: true });

    this._buildDom();
    this._bindEvents();
    this._intervalId = window.setInterval(() => this._refreshHud(), 500);
    this._refreshHud();
  }

  _buildDom() {
    // Full-viewport reference photo overlay (pointer-events: none)
    this.overlayImg = document.createElement('img');
    this.overlayImg.alt = 'Reference comparison overlay';
    Object.assign(this.overlayImg.style, {
      position: 'fixed',
      inset: '0',
      width: '100vw',
      height: '100vh',
      objectFit: 'cover',
      pointerEvents: 'none',
      opacity: '0',
      display: 'none',
      zIndex: '9000',
    });
    document.body.appendChild(this.overlayImg);

    // Compact dark diagnostic panel (bottom-right above FPS badge)
    this.panel = document.createElement('div');
    this.panel.id = 'simverse-debug-toolkit';
    Object.assign(this.panel.style, {
      position: 'fixed',
      right: '14px',
      bottom: '58px',
      width: '292px',
      padding: '10px 12px',
      borderRadius: '10px',
      background: 'rgba(14, 17, 22, 0.88)',
      color: '#e6edf3',
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      fontSize: '11px',
      lineHeight: '1.45',
      border: '1px solid rgba(255,255,255,0.14)',
      boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
      zIndex: '9500',
      userSelect: 'text',
    });

    this.panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-weight:700;color:#93c5fd;">
        <span>SIMVERSE DEBUG (?debug=1)</span>
        <span id="sv-dbg-ab-badge" style="padding:1px 6px;border-radius:4px;background:#1f2937;color:#f8fafc;">--</span>
      </div>
      <div id="sv-dbg-stats" style="white-space:pre;color:#cbd5e1;margin-bottom:8px;">Loading stats...</div>
      <div style="display:flex;gap:6px;margin-bottom:8px;">
        <button id="sv-dbg-flip" style="flex:1;padding:4px 6px;border-radius:5px;border:1px solid #334155;background:#1e293b;color:#f8fafc;cursor:pointer;font-size:11px;">A/B Flip (B)</button>
        <button id="sv-dbg-probe" style="flex:1;padding:4px 6px;border-radius:5px;border:1px solid #334155;background:#1e293b;color:#f8fafc;cursor:pointer;font-size:11px;">Probe Luma (L)</button>
      </div>
      <canvas id="sv-dbg-hist" width="268" height="44" style="width:100%;height:44px;background:#0b0f14;border-radius:5px;border:1px solid #1e293b;margin-bottom:6px;display:block;"></canvas>
      <div id="sv-dbg-luma" style="white-space:pre;color:#a7f3d0;margin-bottom:8px;">Press L to sample luminance</div>
      <div style="border-top:1px solid rgba(255,255,255,0.1);padding-top:6px;margin-bottom:6px;">
        <label style="display:block;color:#94a3b8;margin-bottom:4px;">Reference Photo Overlay:</label>
        <input id="sv-dbg-ref-file" type="file" accept="image/*" style="width:100%;font-size:10px;color:#cbd5e1;margin-bottom:4px;" />
        <div style="display:flex;align-items:center;gap:6px;">
          <span style="color:#94a3b8;">Opacity</span>
          <input id="sv-dbg-ref-opacity" type="range" min="0" max="100" value="45" style="flex:1;" />
          <span id="sv-dbg-ref-val" style="width:30px;text-align:right;">45%</span>
        </div>
      </div>
      <button id="sv-dbg-copy" style="width:100%;padding:5px 8px;border-radius:5px;border:1px solid #2563eb;background:#1d4ed8;color:#fff;cursor:pointer;font-size:11px;font-weight:600;">Copy Diagnostic JSON</button>
      <div id="sv-dbg-bake-gallery" style="display:none;margin-top:8px;border-top:1px solid rgba(255,255,255,0.12);padding-top:6px;white-space:pre;color:#fde68a;font-size:10px;max-height:140px;overflow:auto;"></div>
    `;

    document.body.appendChild(this.panel);

    this.abBadge = this.panel.querySelector('#sv-dbg-ab-badge');
    this.statsEl = this.panel.querySelector('#sv-dbg-stats');
    this.lumaEl = this.panel.querySelector('#sv-dbg-luma');
    this.histCanvas = this.panel.querySelector('#sv-dbg-hist');
    this.histCtx = this.histCanvas.getContext('2d');
    this.refInput = this.panel.querySelector('#sv-dbg-ref-file');
    this.refSlider = this.panel.querySelector('#sv-dbg-ref-opacity');
    this.refVal = this.panel.querySelector('#sv-dbg-ref-val');
    this.copyBtn = this.panel.querySelector('#sv-dbg-copy');
    this.bakeGalleryEl = this.panel.querySelector('#sv-dbg-bake-gallery');
    if (new URLSearchParams(window.location.search).get('debug') === 'bake') {
      this._loadBakeGallery();
    }
  }

  async _loadBakeGallery() {
    this.bakeGalleryEl.style.display = 'block';
    this.bakeGalleryEl.textContent = 'Checking ./high/gi_v4_manifest.json ...';
    try {
      const res = await fetch('./high/gi_v4_manifest.json', { cache: 'no-cache' });
      if (!res.ok) {
        this.bakeGalleryEl.textContent = 'v4 Bake: NOT FOUND\nRun RUN_BLENDER_BAKE_V4.bat';
        return;
      }
      const m = await res.json();
      const lines = [
        `v4 BAKE OK (${m.blenderVersion || 'Blender'}, ${m.lightmapRes}px, ${m.samples} spp)`,
        ...Object.entries(m.files || {}).map(([k, v]) => `✓ ${k} (${(v / 1048576).toFixed(2)} MB)`),
      ];
      this.bakeGalleryEl.textContent = lines.join('\n');
    } catch {
      this.bakeGalleryEl.textContent = 'v4 Bake: NOT FOUND\nRun RUN_BLENDER_BAKE_V4.bat';
    }
  }

  _bindEvents() {
    this.panel.querySelector('#sv-dbg-flip').addEventListener('click', () => this.toggleAB());
    this.panel.querySelector('#sv-dbg-probe').addEventListener('click', () => this.probeLuminance());

    this.refInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (this._overlayUrl) URL.revokeObjectURL(this._overlayUrl);
      this._overlayUrl = URL.createObjectURL(file);
      this.overlayImg.src = this._overlayUrl;
      this.overlayImg.style.display = 'block';
      this.overlayImg.style.opacity = String(Number(this.refSlider.value) / 100);
    });

    this.refSlider.addEventListener('input', () => {
      const v = Number(this.refSlider.value);
      this.refVal.textContent = `${v}%`;
      if (this._overlayUrl) {
        this.overlayImg.style.display = v > 0 ? 'block' : 'none';
        this.overlayImg.style.opacity = String(v / 100);
      }
    });

    this.copyBtn.addEventListener('click', async () => {
      const payload = {
        quality: this.getQuality(),
        lighting: this.getLighting(),
        fps: this.lastFps,
        frameMs: Number(this.lastFrameMs.toFixed(2)),
        stats: this.getStats(),
        luminance: this.lastProbe || this.probeLuminance(),
      };
      const text = JSON.stringify(payload, null, 2);
      try {
        await navigator.clipboard.writeText(text);
        this.copyBtn.textContent = 'Copied JSON!';
      } catch {
        console.log('[SimVerse Debug JSON]', text);
        this.copyBtn.textContent = 'Logged to Console';
      }
      window.setTimeout(() => {
        this.copyBtn.textContent = 'Copy Diagnostic JSON';
      }, 1500);
    });

    this._onKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'b' || e.key === 'B') {
        this.toggleAB();
      } else if (e.key === 'l' || e.key === 'L') {
        this.probeLuminance();
      }
    };
    window.addEventListener('keydown', this._onKeyDown);
  }

  toggleAB() {
    const cur = this.getQuality();
    const next = cur === 'high' ? 'standard' : 'high';
    this.setQuality(next);
    this._refreshHud();
  }

  recordFrame(fps, frameMs) {
    this.lastFps = fps;
    this.lastFrameMs = frameMs;
  }

  /**
   * Forces a fresh render pass and samples a 64x36 downsampled sRGB frame
   * to measure luminance distribution, dynamic range in stops, and clipping.
   */
  probeLuminance() {
    if (!this.canvas || !this._probeCtx) return null;
    this.engine.render();
    this._probeCtx.drawImage(this.canvas, 0, 0, 64, 36);
    const { data } = this._probeCtx.getImageData(0, 0, 64, 36);
    const count = 64 * 36;
    const lumas = new Float32Array(count);
    const bins = new Uint32Array(16);

    let sum = 0;
    let blackCount = 0;
    let whiteCount = 0;

    for (let i = 0; i < count; i++) {
      const idx = i * 4;
      const r = data[idx] / 255;
      const g = data[idx + 1] / 255;
      const b = data[idx + 2] / 255;
      const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      lumas[i] = y;
      sum += y;
      if (y < 0.01) blackCount += 1;
      if (y > 0.98) whiteCount += 1;
      const bin = Math.min(15, Math.floor(y * 16));
      bins[bin] += 1;
    }

    lumas.sort();
    const pct = (p) => lumas[Math.min(count - 1, Math.floor(p * (count - 1)))];
    const p5 = pct(0.05);
    const p50 = pct(0.50);
    const p95 = pct(0.95);
    const p99 = pct(0.99);
    const stops = Math.log2(Math.max(p99, 0.002) / Math.max(p5, 0.002));

    this.lastProbe = {
      mean: Number((sum / count).toFixed(4)),
      p5: Number(p5.toFixed(4)),
      p50: Number(p50.toFixed(4)),
      p95: Number(p95.toFixed(4)),
      p99: Number(p99.toFixed(4)),
      contrastStops: Number(stops.toFixed(2)),
      pctBlack: Number(((blackCount / count) * 100).toFixed(2)),
      pctWhite: Number(((whiteCount / count) * 100).toFixed(2)),
      bins: Array.from(bins),
    };

    this._drawHistogram(bins);
    this.lumaEl.textContent =
      `Mean: ${this.lastProbe.mean} | P50: ${this.lastProbe.p50}\n` +
      `P5: ${this.lastProbe.p5} | P95: ${this.lastProbe.p95} | P99: ${this.lastProbe.p99}\n` +
      `Range: ${this.lastProbe.contrastStops} stops | Blk:${this.lastProbe.pctBlack}% Wht:${this.lastProbe.pctWhite}%`;

    return this.lastProbe;
  }

  _drawHistogram(bins) {
    const ctx = this.histCtx;
    const w = this.histCanvas.width;
    const h = this.histCanvas.height;
    ctx.clearRect(0, 0, w, h);
    const maxVal = Math.max(1, ...bins);
    const barW = w / 16;
    for (let i = 0; i < 16; i++) {
      const bh = Math.round((bins[i] / maxVal) * (h - 6));
      ctx.fillStyle = i === 0 ? '#ef4444' : i === 15 ? '#f59e0b' : '#60a5fa';
      ctx.fillRect(Math.round(i * barW + 1), h - bh, Math.max(2, Math.floor(barW - 2)), bh);
    }
  }

  _refreshHud() {
    const s = this.getStats();
    const q = this.getQuality();
    const exp = this.engine?.renderer?.toneMappingExposure ?? 1.0;
    this.abBadge.textContent = `${q.toUpperCase()} · ${this.getLighting()}`;
    this.abBadge.style.background = q === 'high' ? '#1e3a8a' : '#374151';

    const hp = s.highProps || {};
    this.statsEl.textContent =
      `FPS: ${this.lastFps} (${this.lastFrameMs.toFixed(1)} ms) | Exp: ${exp.toFixed(2)}\n` +
      `Calls: ${s.calls ?? '--'} | Tris: ${s.triangles ? (s.triangles / 1000).toFixed(1) + 'k' : '--'}\n` +
      `GI:${s.hasBakedGi ? 'Y' : 'N'} SH:${s.hasBakedSH ? 'Y' : 'N'} Probes:${s.hasBakedProbes ? 'Y' : 'N'} (${s.activeProbeZone || '-'})\n` +
      `Props:${hp.totalPlaced ?? 0} Snap:${hp.raySnapped ?? 0} Inst:${hp.instancedBatches ?? 0} Wear:${hp.wearPatchedMaterials ?? 0}`;
  }

  dispose() {
    window.clearInterval(this._intervalId);
    window.removeEventListener('keydown', this._onKeyDown);
    if (this._overlayUrl) URL.revokeObjectURL(this._overlayUrl);
    this.overlayImg?.remove();
    this.panel?.remove();
  }
}
