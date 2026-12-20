/**
 * Physically-grounded Web Audio API classroom ambience (muted by default):
 * 1. Quiet natural indoor room tone + faint ceiling cassette HVAC airflow
 * 2. Dynamic window wind gusts synced directly to the 3D curtain gust physics
 * 3. Subtle muffled 1 Hz mechanical classroom wall-clock tick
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
  }

  init() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.0001;
    this.masterGain.connect(this.ctx.destination);

    // 4-second seamless pink noise buffer
    const sr = this.ctx.sampleRate;
    const len = sr * 4;
    const noiseBuffer = this.ctx.createBuffer(1, len, sr);
    const data = noiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    }

    // Layer 1: Quiet indoor classroom room tone (low-passed air & distant building hum)
    const roomSrc = this.ctx.createBufferSource();
    roomSrc.buffer = noiseBuffer;
    roomSrc.loop = true;

    const roomFilter = this.ctx.createBiquadFilter();
    roomFilter.type = 'lowpass';
    roomFilter.frequency.value = 180;
    roomFilter.Q.value = 0.6;

    const roomGain = this.ctx.createGain();
    roomGain.gain.value = 0.32;

    roomSrc.connect(roomFilter);
    roomFilter.connect(roomGain);
    roomGain.connect(this.masterGain);

    // Layer 2: Dynamic wind-gust airflow synced to 3D curtain gusts
    const gustSrc = this.ctx.createBufferSource();
    gustSrc.buffer = noiseBuffer;
    gustSrc.loop = true;

    this.gustFilter = this.ctx.createBiquadFilter();
    this.gustFilter.type = 'bandpass';
    this.gustFilter.frequency.value = 320;
    this.gustFilter.Q.value = 1.1;

    this.gustGain = this.ctx.createGain();
    this.gustGain.gain.value = 0.18;

    gustSrc.connect(this.gustFilter);
    this.gustFilter.connect(this.gustGain);
    this.gustGain.connect(this.masterGain);

    roomSrc.start();
    gustSrc.start();
    this.nodes = [roomSrc, gustSrc];

    // Layer 3: Subtle muffled mechanical wall-clock tick (1 Hz)
    this.tickTimer = window.setInterval(() => {
      if (!this.isEnabled || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1150, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.018);
      env.gain.setValueAtTime(0.035, now);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
      osc.connect(env);
      env.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.032);
    }, 1000);
  }

  /**
   * Modulates window breeze rush in real time with the 3D curtain wind gust strength (0..1).
   */
  setGustStrength(gust) {
    if (!this.isEnabled || !this.ctx || !this.gustFilter || !this.gustGain) return;
    const now = this.ctx.currentTime;
    const g = Math.max(0, Math.min(1, gust));
    this.gustFilter.frequency.setTargetAtTime(240 + g * 440, now, 0.18);
    this.gustGain.gain.setTargetAtTime(0.10 + g * 0.42, now, 0.18);
  }

  toggle() {
    this.init();
    if (!this.ctx || !this.masterGain) return false;
    if (this.ctx.state === 'suspended') this.ctx.resume();

    this.isEnabled = !this.isEnabled;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
    this.masterGain.gain.linearRampToValueAtTime(this.isEnabled ? 0.35 : 0.0001, now + 0.65);
    return this.isEnabled;
  }

  setPaused(paused) {
    if (!this.ctx || !this.isEnabled) return;
    if (paused && this.ctx.state === 'running') this.ctx.suspend();
    else if (!paused && this.ctx.state === 'suspended') this.ctx.resume();
  }

  dispose() {
    if (this.tickTimer) clearInterval(this.tickTimer);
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
