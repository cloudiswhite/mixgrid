// Sampler internal. Suara bawaan disintesis, jadi tidak ada file sampel yang perlu lisensi.
// Sengaja tanpa kompresor: DynamicsCompressor menambah jeda sekitar 6 ms.
const TAU = Math.PI * 2;
const env = (t, a, d) => (t < a ? t / a : Math.exp(-(t - a) / d));
let seed = 7;
const noise = () => ((seed = (seed * 16807) % 2147483647) / 1073741823.5) - 1;
const saw = (x) => 2 * (x - Math.floor(x + 0.5));

function sweep(sr, len, fn) {
  const out = new Float32Array(Math.floor(sr * len)); let ph = 0;
  for (let i = 0; i < out.length; i++) { const t = i / sr, [f, g] = fn(t); ph += f / sr; out[i] = g(ph, t); }
  return out;
}
function high(buf, k) { let lo = 0; for (let i = 0; i < buf.length; i++) { lo += (buf[i] - lo) * k; buf[i] -= lo; } return buf; }
const hiss = (sr, len, d, k) => high(sweep(sr, len, (t) => [0, () => noise() * env(t, 0.001, d)]), k);

export const SOUNDS = {
  kick: ['Kick', (sr) => sweep(sr, 0.45, (t) => [46 + 190 * Math.exp(-t * 34), (p) => Math.sin(TAU * p) * env(t, 0.001, 0.13)])],
  snare: ['Snare', (sr) => { const n = hiss(sr, 0.28, 0.07, 0.25); return sweep(sr, 0.28, (t) => [185 + 90 * Math.exp(-t * 60), (p) => Math.sin(TAU * p) * 0.55 * env(t, 0.001, 0.05)]).map((v, i) => v + n[i] * 0.75); }],
  clap: ['Clap', (sr) => high(sweep(sr, 0.3, (t) => [0, () => noise() * (t < 0.03 ? Math.exp(-(t % 0.01) * 260) : Math.exp(-(t - 0.03) / 0.06))]), 0.2)],
  hatc: ['Hat tutup', (sr) => hiss(sr, 0.09, 0.018, 0.75).map((v) => v * 1.3)],
  hato: ['Hat buka', (sr) => hiss(sr, 0.45, 0.13, 0.75).map((v) => v * 1.2)],
  rim: ['Rim', (sr) => sweep(sr, 0.08, (t) => [1720, (p) => (Math.sin(TAU * p) + Math.sin(TAU * p * 0.47)) * 0.5 * env(t, 0.0005, 0.012)])],
  tomlo: ['Tom rendah', (sr) => sweep(sr, 0.5, (t) => [88 + 60 * Math.exp(-t * 18), (p) => Math.sin(TAU * p) * env(t, 0.001, 0.14)])],
  tomhi: ['Tom tinggi', (sr) => sweep(sr, 0.4, (t) => [160 + 90 * Math.exp(-t * 20), (p) => Math.sin(TAU * p) * env(t, 0.001, 0.1)])],
  crash: ['Crash', (sr) => hiss(sr, 1.6, 0.45, 0.55)],
  shaker: ['Shaker', (sr) => hiss(sr, 0.14, 0.03, 0.6).map((v, i) => v * Math.min(1, i / (sr * 0.02)))],
  cowbell: ['Cowbell', (sr) => sweep(sr, 0.35, (t) => [540, (p) => (Math.sign(Math.sin(TAU * p)) + Math.sign(Math.sin(TAU * p * 1.48))) * 0.28 * env(t, 0.001, 0.08)])],
  bass: ['Bass', (sr) => sweep(sr, 1.4, (t) => [55, (p) => Math.tanh((Math.sin(TAU * p) + 0.5 * saw(p) * Math.exp(-t * 5)) * 1.6) * 0.75 * env(t, 0.003, 0.6)])],
  chord: ['Chord', (sr) => sweep(sr, 1.4, (t) => [220, (p) => [1, 1.1892, 1.4983, 1.7818].reduce((s, r) => s + saw(p * r) + saw(p * r * 1.006), 0) * 0.13 * env(t, 0.004, 0.4)])],
  siren: ['Sirene', (sr) => sweep(sr, 3, (t) => [760 + 330 * Math.sin(TAU * 2.2 * t), (p) => Math.sin(TAU * p) * 0.55 * Math.min(1, t * 90, (3 - t) * 20)])],
  laser: ['Laser', (sr) => sweep(sr, 0.4, (t) => [180 + 3200 * Math.exp(-t * 13), (p) => saw(p) * 0.5 * env(t, 0.001, 0.12)])],
  horn: ['Horn', (sr) => sweep(sr, 0.9, (t) => [312 - 18 * Math.exp(-t * 30), (p) => Math.tanh((saw(p) + saw(p * 1.26) + saw(p * 1.5)) * 0.9) * 0.5 * Math.min(1, t * 120, (0.9 - t) * 9)])],
  riser: ['Riser', (sr) => sweep(sr, 3, (t) => [140 * Math.pow(2, t * 1.4), (p) => (saw(p) * 0.35 + noise() * 0.25 * (t / 3)) * (0.25 + t / 4) * Math.min(1, (3 - t) * 40)])],
};

export class Audio {
  constructor() { this.buffers = new Map(); this.voices = new Map(); this.level = 0.8; }
  // Suara bawaan dibuat satu per satu saat aplikasi menganggur, supaya ketukan pertama tidak terlambat.
  prepare() {
    const id = Object.keys(SOUNDS).find((k) => !this.buffers.has(k));
    if (!id) return false;
    const data = SOUNDS[id][1](44100), b = new AudioBuffer({ length: data.length, numberOfChannels: 1, sampleRate: 44100 });
    b.getChannelData(0).set(data); this.buffers.set(id, b);
    return true;
  }
  warm() { const step = () => { if (this.prepare()) setTimeout(step, 5); }; if (globalThis.AudioBuffer) setTimeout(step, 50); }
  // Browser hanya mengizinkan audio setelah sentuhan pertama.
  unlock() {
    if (!this.ctx) {
      const C = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!C) return;
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
      this.ctx = new C({ latencyHint: 0 });
      this.main = this.ctx.createGain(); this.main.gain.value = this.level;
      const clip = this.ctx.createWaveShaper(), c = new Float32Array(1025);
      for (let i = 0; i < 1025; i++) { const x = (i / 512 - 1) * 1; c[i] = Math.abs(x) < 0.7 ? x : Math.sign(x) * (0.7 + 0.3 * Math.tanh((Math.abs(x) - 0.7) / 0.3)); }
      clip.curve = c;
      this.main.connect(clip).connect(this.ctx.destination);
      while (this.prepare());
      for (const [id, raw] of this.pending || []) this.load(id, raw).catch(() => {});
      this.pending = null;
    }
    if (this.ctx.state !== 'running') this.ctx.resume();
  }
  async load(id, arrayBuffer) {
    if (!this.ctx) { (this.pending ||= new Map()).set(id, arrayBuffer); return; }
    this.buffers.set(id, await this.ctx.decodeAudioData(arrayBuffer.slice(0)));
  }
  setLevel(v) { this.level = v; if (this.main) this.main.gain.value = v; }
  play(key, d, vel) {
    if (!this.ctx) this.unlock();
    const buf = this.buffers.get(d.sound);
    if (!this.ctx || !buf) return;
    this.stop(key);
    if (d.choke) for (const [k, v] of this.voices) if (v.choke === d.choke) this.stop(k);
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = buf; src.playbackRate.value = Math.pow(2, d.pitch / 12);
    src.loop = d.mode === 'toggle';
    g.gain.value = d.gain * Math.pow(vel / 127, 1.4);
    src.connect(g).connect(this.main); src.start();
    const voice = { src, g, choke: d.choke };
    this.voices.set(key, voice);
    src.onended = () => { if (this.voices.get(key) === voice) this.voices.delete(key); g.disconnect(); };
  }
  stop(key) {
    const v = this.voices.get(key);
    if (!v) return;
    this.voices.delete(key);
    const t = this.ctx.currentTime;
    v.g.gain.setTargetAtTime(0, t, 0.006); v.src.stop(t + 0.05);
  }
  stopAll() { for (const k of [...this.voices.keys()]) this.stop(k); }
  latency() { return this.ctx ? ((this.ctx.baseLatency || 0) + (this.ctx.outputLatency || 0)) * 1000 : null; }
}

// Sampel milik pengguna disimpan di IndexedDB perangkat ini.
const db = () => new Promise((ok, no) => {
  const r = indexedDB.open('mixgrid', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('samples');
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
export const samples = {
  mem: new Map(),
  async put(id, v) {
    this.mem.set(id, v);
    try { const d = await db(); await new Promise((ok, no) => { const t = d.transaction('samples', 'readwrite'); t.objectStore('samples').put(v, id); t.oncomplete = ok; t.onerror = no; }); return true; } catch { return false; }
  },
  async all() {
    try {
      const s = (await db()).transaction('samples').objectStore('samples');
      const get = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = no; });
      const [k, v] = await Promise.all([get(s.getAllKeys()), get(s.getAll())]);
      k.forEach((id, i) => this.mem.set(id, v[i]));
    } catch {}
    return this.mem;
  },
};
