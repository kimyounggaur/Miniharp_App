// 하프 소리. 앱 연주 화면의 합성음(배음 7개, 뜯는 잡음, 잔향)을 음마다 미리 만들어 두고 정한 시각에 튼다. 소리 장치(AudioContext)는 앱의 것을 함께 쓴다.
const PART = [[1, 1], [2, 0.55], [3, 0.34], [4, 0.2], [5, 0.13], [6, 0.08], [7, 0.05]];

async function render(hz, midi, rate) {
  const decay = Math.max(1.6, 4.2 - (midi - 48) * 0.07), c = new OfflineAudioContext(1, Math.ceil(rate * (decay + 0.1)), rate), voice = c.createGain(), low = c.createBiquadFilter();
  voice.gain.setValueAtTime(0.0001, 0); voice.gain.exponentialRampToValueAtTime(0.9, 0.004); voice.gain.exponentialRampToValueAtTime(0.0001, decay);
  low.type = "lowpass"; low.Q.value = 0.5; low.frequency.setValueAtTime(Math.min(13000, hz * 16), 0); low.frequency.exponentialRampToValueAtTime(Math.max(800, hz * 3), decay);
  for (const [h, a] of PART) { if (hz * h > 15000) continue; const o = c.createOscillator(), g = c.createGain(); o.frequency.value = hz * h; g.gain.setValueAtTime(a, 0); g.gain.exponentialRampToValueAtTime(0.0001, decay / Math.sqrt(h)); o.connect(g).connect(voice); o.start(0); o.stop(decay + 0.08); }
  const n = Math.floor(rate * 0.018), b = c.createBuffer(1, n, rate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; f.type = "bandpass"; f.frequency.value = Math.min(8000, hz * 4); f.Q.value = 0.7; g.gain.setValueAtTime(0.05, 0); g.gain.exponentialRampToValueAtTime(0.0001, 0.018); s.connect(f).connect(g).connect(voice); s.start(0);
  voice.connect(low).connect(c.destination); return c.startRendering();
}

export class Sound {
  constructor(list, context) { this.list = Object.fromEntries(list.map((s) => [s.note, s])); this.buf = {}; this.live = []; this.context = context; this.volume = 0.82; }
  open() { // 손으로 누른 순간에 불러야 소리가 열린다
    if (!this.ctx) {
      const c = this.context?.(); if (!c) return; this.ctx = c; const r = c.sampleRate, len = Math.floor(r * 1.9), ir = c.createBuffer(2, len, r);
      for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
      this.master = c.createGain(); this.master.gain.value = this.volume; const wet = c.createGain(), conv = c.createConvolver(), lim = c.createDynamicsCompressor(); lim.threshold.value = -8; lim.ratio.value = 6; conv.buffer = ir; wet.gain.value = 0.18; this.wet = wet; wet.connect(conv).connect(this.master); this.master.connect(lim).connect(c.destination);
    }
    if (this.ctx.state !== "running") this.ctx.resume?.().catch(() => {});
  }
  load(notes) { return Promise.all(notes.map(async (n) => { if (!this.buf[n]) { this.buf[n] = render(this.list[n].hz, this.list[n].midi, this.ctx?.sampleRate || 44100); } this.buf[n] = await this.buf[n]; })); }
  get now() { return this.ctx ? this.ctx.currentTime : 0; }
  get lag() { const c = this.ctx; return c ? Math.min(0.25, c.outputLatency || c.baseLatency || 0) : 0; } // 스피커에서 나올 때까지 걸리는 시간
  play(note, at, stop) {
    const b = this.buf[note]; if (!this.ctx || !(b instanceof AudioBuffer)) return; const c = this.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = 0.5; s.connect(g); g.connect(this.master); g.connect(this.wet); const t = Math.max(at, c.currentTime); s.start(t); if (stop) g.gain.setTargetAtTime(0, Math.max(stop, t + 0.05), 0.035);
    const v = { s, g, note, at: t }; this.live.push(v); s.onended = () => { this.live = this.live.filter((q) => q !== v); };
  }
  cancel(after) { for (const v of this.live) if (v.at > after) { try { v.s.stop(); } catch { /* 이미 멈춤 */ } } this.live = this.live.filter((v) => v.at <= after); }
  hush(sec = 0.12) { const t = this.now; for (const v of this.live) { v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, sec / 3); try { v.s.stop(Math.max(t, v.at) + sec * 2); } catch { /* 이미 멈춤 */ } } this.live = []; }
  setVolume(v) { this.volume = Math.max(0, Math.min(1, +v)); if (this.master) this.master.gain.setTargetAtTime(this.volume, this.now, 0.02); }
}
