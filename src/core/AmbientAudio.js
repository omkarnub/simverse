/**
 * Cinema-grade Web Audio API classroom ambience (100% procedural, works offline, muted by default):
 * 1. Seamless 8-second stereo decorrelated pink noise (zero loop clicks, zero comb filtering)
 * 2. Warm sunlit indoor classroom room tone
 * 3. Directional left-window breeze rush synced to the 3D curtain gust physics (softened for phone speakers)
 * 4. Authentic alternating wooden wall-clock tick-tock panned subtly front-right to match the 3D clock
 * 5. Ultra-subtle breathing warm harmonic air for calm afternoon depth
 */
export class AmbientAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.gustFilter = null;
    this.gustGain = null;
    this.isEnabled = false;
    this.nodes = [];
    this.tickTimer = null;
    this._tickAlt = false;
    this._clickBuffer = null;
  }

  /**
   * Generates a seamless 8-second stereo pink-noise buffer with independent L/R channels
   * and a 0.35s cosine crossfade at the wrap boundary so looping is 100% click-free.
   */
  _createSeamlessStereoNoise(ctx, seconds = 8) {
    const sr = ctx.sampleRate;
    const len = sr * seconds;
    const fadeSamples = Math.floor(sr * 0.35);
    const totalGen = len + fadeSamples;
    const buffer = ctx.createBuffer(2, len, sr);

    for (let ch = 0; ch < 2; ch++) {
      const raw = new Float32Array(totalGen);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < totalGen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        raw[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.042;
        b6 = white * 0.115926;
      }

      const out = buffer.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        out[i] = raw[i];
      }
      // Equal-power cosine crossfade tail into head for an invisible loop seam
      for (let i = 0; i < fadeSamples; i++) {
        const t = i / fadeSamples;
        const fadeIn = Math.sin(t * Math.PI * 0.5);
        const fadeOut = Math.cos(t * Math.PI * 0.5);
        out[i] = out[i] * fadeIn + raw[len + i] * fadeOut;
      }
    }

    return buffer;
  }

  /**
   * Short 14ms damped noise impulse used to synthesize a soft, realistic mechanical clock tick-tock.
   */
  _createClockImpulse(ctx) {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * 0.014);
    const buf = ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.exp(-i / (sr * 0.0022));
      data[i] = (Math.random() * 2 - 1) * env;
    }
    return buf;
  }

  _createPanner(ctx, panValue) {
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = panValue;
      return p;
    }
    const g = ctx.createGain();
    g.gain.value = 1;
    return g;
  }

  init() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.0001;

    // Gentle master warmth rolloff so mobile speakers never sound harsh or hissy
    const masterWarmth = this.ctx.createBiquadFilter();
    masterWarmth.type = 'lowpass';
    masterWarmth.frequency.value = 2600;
    masterWarmth.Q.value = 0.5;

    this.masterGain.connect(masterWarmth);
    masterWarmth.connect(this.ctx.destination);

    const roomBuffer = this._createSeamlessStereoNoise(this.ctx, 8);
    const breezeBuffer = this._createSeamlessStereoNoise(this.ctx, 8);
    this._clickBuffer = this._createClockImpulse(this.ctx);

    // Layer 1: Quiet warm indoor classroom room tone
    const roomSrc = this.ctx.createBufferSource();
    roomSrc.buffer = roomBuffer;
    roomSrc.loop = true;

    const roomLpf = this.ctx.createBiquadFilter();
    roomLpf.type = 'lowpass';
    roomLpf.frequency.value = 165;
    roomLpf.Q.value = 0.55;

    const roomGain = this.ctx.createGain();
    roomGain.gain.value = 0.34;

    roomSrc.connect(roomLpf);
    roomLpf.connect(roomGain);
    roomGain.connect(this.masterGain);

    // Layer 2: Soft directional breeze from the left windows (synced to 3D curtain gusts)
    const gustSrc = this.ctx.createBufferSource();
    gustSrc.buffer = breezeBuffer;
    gustSrc.loop = true;

    this.gustFilter = this.ctx.createBiquadFilter();
    this.gustFilter.type = 'bandpass';
    this.gustFilter.frequency.value = 300;
    this.gustFilter.Q.value = 0.85;

    const gustSoftener = this.ctx.createBiquadFilter();
    gustSoftener.type = 'lowpass';
    gustSoftener.frequency.value = 980;
    gustSoftener.Q.value = 0.5;

    this.gustGain = this.ctx.createGain();
    this.gustGain.gain.value = 0.14;

    const gustPan = this._createPanner(this.ctx, -0.42);

    gustSrc.connect(this.gustFilter);
    this.gustFilter.connect(gustSoftener);
    gustSoftener.connect(this.gustGain);
    this.gustGain.connect(gustPan);
    gustPan.connect(this.masterGain);

    // Layer 3: Ultra-subtle sunlit afternoon harmonic air (barely-there warm calm)
    const padFilter = this.ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 280;
    const padGain = this.ctx.createGain();
    padGain.gain.value = 0.011;
    padFilter.connect(padGain);
    padGain.connect(this.masterGain);

    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.value = 130.81; // C3
    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.value = 196.0; // G3
    osc1.connect(padFilter);
    osc2.connect(padFilter);

    // Slow breathing LFO on the warm air
    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.08;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 0.004;
    lfo.connect(lfoGain);
    lfoGain.connect(padGain.gain);

    roomSrc.start();
    gustSrc.start();
    osc1.start();
    osc2.start();
    lfo.start();
    this.nodes = [roomSrc, gustSrc, osc1, osc2, lfo];

    // Pre-built front-right panner for the classroom wall clock
    this._clockPan = this._createPanner(this.ctx, 0.24);
    this._clockPan.connect(this.masterGain);
  }

  _startClockTicker() {
    if (this.tickTimer) return;
    this.tickTimer = window.setInterval(() => {
      if (!this.isEnabled || !this.ctx || this.ctx.state !== 'running' || !this._clickBuffer) return;
      const now = this.ctx.currentTime;
      const isTick = this._tickAlt;
      this._tickAlt = !this._tickAlt;

      // Soft filtered wood-case escapement impulse (tick slightly brighter than tock)
      const src = this.ctx.createBufferSource();
      src.buffer = this._clickBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = isTick ? 1480 : 1180;
      bp.Q.value = 3.2;

      const body = this.ctx.createBiquadFilter();
      body.type = 'peaking';
      body.frequency.value = 380;
      body.gain.value = 4.5;

      const g = this.ctx.createGain();
      g.gain.value = isTick ? 0.052 : 0.040;

      src.connect(bp);
      bp.connect(body);
      body.connect(g);
      g.connect(this._clockPan);
      src.start(now);
    }, 1000);
  }

  _stopClockTicker() {
    if (this.tickTimer) {
      window.clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  /**
   * Modulates window breeze rush in real time with the 3D curtain wind gust strength (0..1).
   */
  setGustStrength(gust) {
    if (!this.isEnabled || !this.ctx || !this.gustFilter || !this.gustGain) return;
    const now = this.ctx.currentTime;
    const g = Math.max(0, Math.min(1, gust));
    this.gustFilter.frequency.setTargetAtTime(240 + g * 320, now, 0.28);
    this.gustGain.gain.setTargetAtTime(0.09 + g * 0.28, now, 0.28);
  }

  setEnabled(nextEnabled) {
    const want = Boolean(nextEnabled);
    if (want) {
      this.init();
      if (!this.ctx || !this.masterGain) return false;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.isEnabled = true;
      this._startClockTicker();
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.linearRampToValueAtTime(0.42, now + 0.75);
      return true;
    }

    this.isEnabled = false;
    this._stopClockTicker();
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.45);
    }
    return false;
  }

  toggle() {
    return this.setEnabled(!this.isEnabled);
  }

  setPaused(paused) {
    if (!this.ctx || !this.isEnabled) return;
    if (paused && this.ctx.state === 'running') {
      this._stopClockTicker();
      this.ctx.suspend().catch(() => {});
    } else if (!paused && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
      this._startClockTicker();
    }
  }

  dispose() {
    this._stopClockTicker();
    this.nodes.forEach((n) => {
      try {
        n.stop();
      } catch {
        // ignore
      }
    });
    this.ctx?.close?.();
  }
}
