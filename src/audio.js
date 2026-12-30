// Sampler internal, efek, dan perekam. Sengaja tanpa kompresor: DynamicsCompressor menambah jeda sekitar 6 ms.
import { SOUNDS, LOOPS, LEVEL, isPro, render, zoneOf } from './sounds.js';

const TONAL = new Set(['Bass', 'Akor', 'Melodi', 'Alat musik']);
import { CHORDS, endless } from './model.js';
export class Audio {
  constructor() { this.buffers = new Map(); this.voices = new Map(); this.live = new Set(); this.late = new Map(); this.level = 0.8; this.bpm = 120; this.wait = new Set(); }
  now() { return this.ctx ? this.ctx.currentTime : 0; }

  // Rekaman asli ditanam sebagai MP3 di dalam halaman dan dibaca saat dipakai saja, supaya hemat memori.
  recording(id) {
    if (this.buffers.has(id) || (this.reading ||= new Map()).has(id)) return this.reading?.get(id);
    const job = (async () => {
      const list = this.pack?.()?.[id], s = SOUNDS[id]; if (!list) return;
      const C = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext, all = [];
      for (const text of list) {
        const raw = Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer, x = new C(2, 1, 44100);
        const b = await new Promise((ok, no) => { const p = x.decodeAudioData(raw, ok, no); p?.catch?.(no); });
        all.push(b);
      }
      // Nada-nada satu alat musik berbagi satu tingkat volume, lapisan drum masing-masing penuh.
      const lv = LEVEL[s.cat], most = Math.max(...all.map((b) => top(chans(b))));
      this.buffers.set(id, all.map((b) => (s.loop ? cycle(b, lv) : trim(b, s.zones[0][0] ? lv * top(chans(b)) / most : lv, s.cat === 'Efek' ? 0.004 : 0.05)))); this.ready(id);
    })().catch(() => {}).then(() => this.reading.delete(id));
    this.reading.set(id, job); return job;
  }
  // Suara dibuat di worker. Kalau worker tidak tersedia, dibuat satu per satu di sini.
  start(code, ids) {
    if (!globalThis.AudioBuffer) return;
    try {
      this.worker = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
      this.worker.onmessage = ({ data }) => { if (data === 'tick') this.ontick?.(); else this.keep(data.id, data.ch); };
      this.worker.onerror = () => { this.worker = null; if (this.busy) { this.wait = new Set([this.busy, ...this.wait]); this.busy = null; } this.pump(); if (this.beating) this.beat(true); };
    } catch {}
    this.need([...ids, ...Object.keys(SOUNDS).filter((id) => !SOUNDS[id].loop && !SOUNDS[id].rec)]); // pad panjang dibuat saat dipakai, supaya hemat memori
  }
  // Antrean satu per satu: suara yang baru diminta selalu didahulukan.
  need(ids) {
    const all = [...new Set(ids.flatMap((x) => (LOOPS[x] ? LOOPS[x].tracks.map((t) => t.sound) : [x])))];
    for (const id of all) if (SOUNDS[id]?.rec) this.recording(id);
    const want = all.filter((id) => SOUNDS[id] && !SOUNDS[id].rec && !this.buffers.has(id) && id !== this.busy);
    this.wait = new Set([...want, ...this.wait]); this.pump();
  }
  pump() {
    if (this.busy || !this.wait.size) return;
    const id = this.busy = [...this.wait][0]; this.wait.delete(id);
    if (this.worker) this.worker.postMessage(id); else setTimeout(() => { if (this.busy === id) this.make(id); }, 20);
  }
  make(id) { if (!this.buffers.has(id)) this.keep(id, render(id)); }
  keep(id, ch) {
    this.wait.delete(id); if (this.busy === id) { this.busy = null; this.pump(); }
    if (this.buffers.has(id)) return;
    const b = new AudioBuffer({ length: ch[0].length, numberOfChannels: ch.length, sampleRate: 44100 });
    ch.forEach((c, i) => b.getChannelData(i).set(c)); this.buffers.set(id, b);
    this.ready(id);
  }
  ready(id) { for (const [key, a] of [...this.late]) if (a[0].sound === id) { this.late.delete(key); this.play(key, ...a); } }
  // Detak penjadwal untuk jam musik.
  beat(on) {
    this.beating = on; clearInterval(this.timer);
    if (this.worker) this.worker.postMessage(on ? 'start' : 'stop'); else if (on) this.timer = setInterval(() => this.ontick?.(), 25);
  }

  // Browser hanya mengizinkan audio setelah sentuhan pertama.
  unlock() {
    if (!this.ctx) {
      const C = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!C) return;
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
      const x = this.ctx = new C({ latencyHint: 0 });
      this.main = x.createGain(); this.main.gain.value = this.level;
      this.clip = x.createWaveShaper(); const c = new Float32Array(1025);
      for (let i = 0; i < 1025; i++) { const v = i / 512 - 1; c[i] = Math.abs(v) < 0.7 ? v : Math.sign(v) * (0.7 + 0.3 * Math.tanh((Math.abs(v) - 0.7) / 0.3)); }
      this.clip.curve = c;
      this.main.connect(this.clip).connect(x.destination);
      // Echo: 3/4 ketukan mengikuti tempo. Reverb: hall buatan sendiri, 3,2 detik, makin lama makin gelap seperti ruang sungguhan.
      this.echo = x.createGain(); this.dly = x.createDelay(2); const fb = x.createGain(), hp = x.createBiquadFilter();
      hp.type = 'highpass'; hp.frequency.value = 260; fb.gain.value = 0.42; this.dly.delayTime.value = 45 / this.bpm;
      this.echo.connect(hp).connect(this.dly); this.dly.connect(fb).connect(this.dly); this.dly.connect(this.main);
      this.verb = x.createGain(); const cv = x.createConvolver(), n = Math.floor(x.sampleRate * 3.2), ir = x.createBuffer(2, n, x.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; const pre = Math.floor(x.sampleRate * 0.018); for (let i = pre; i < n; i++) { const t = (i - pre) / x.sampleRate, k = 0.12 + 0.6 * Math.exp(-t * 1.6); lp += ((Math.random() * 2 - 1) - lp) * k; d[i] = lp / Math.sqrt(k) * Math.exp(-t * 2.1) * (1 - Math.exp(-t * 60)) * Math.min(1, (n - i) / 4000); } }
      cv.buffer = ir; this.verb.connect(cv).connect(this.main);
      for (const [id, raw] of this.pending || []) this.load(id, raw).catch(() => {});
      this.pending = null;
    }
    if (this.ctx.state !== 'running') this.ctx.resume();
  }
  tempo(bpm) { this.bpm = bpm; if (this.dly) this.dly.delayTime.setTargetAtTime(45 / bpm, this.ctx.currentTime, 0.05); }
  // Mengubah rekaman satu nada dari keyboard menjadi pad yang bisa ditahan selamanya, disetel ke nada C.
  async padFrom(file) {
    const src = await this.ctx.decodeAudioData(await file.arrayBuffer()), sr = src.sampleRate, L = src.getChannelData(0), R = src.numberOfChannels > 1 ? src.getChannelData(1) : L;
    const W = Math.floor(sr * 0.05), env = []; for (let i = 0; i + W <= L.length; i += W) { let s = 0; for (let j = i; j < i + W; j++) s += L[j] * L[j] + R[j] * R[j]; env.push(Math.sqrt(s / W)); }
    const top = Math.max(...env); if (!(top > 1e-4)) throw new Error('hening');
    const a0 = env.findIndex((v) => v > top * 0.1); let z0 = env.length - 1; while (z0 > a0 && env[z0] < top * 0.3) z0--;
    // Awalan dan ekor dibuang; bagian tengah yang stabil dijadikan putaran dengan sambungan melebur.
    const from = (a0 + Math.min(20, Math.floor((z0 - a0) * 0.15))) * W, len = Math.min(z0 * W - from, Math.floor(sr * 16));
    if (len < sr * 2) throw new Error('pendek');
    const f = pitchOf(L, from + Math.floor(len / 3), sr), semi = f ? 12 * Math.log2(130.813 / f) : 0, near = semi - 12 * Math.round(semi / 12), N = len - Math.floor(len * 0.35);
    const looped = [L, R].map((c) => seam(c, from, len));
    // Menyetel ulang nada dengan interpolasi melingkar, jadi titik sambungnya tetap utuh.
    const rate = Math.pow(2, near / 12), M = Math.floor(N / rate), out = looped.map((c) => { const o = new Float32Array(M); for (let i = 0; i < M; i++) { const x = i * N / M, b = Math.floor(x), k = x - b, p = c[(b - 1 + N) % N], q = c[b % N], r = c[(b + 1) % N], s = c[(b + 2) % N]; o[i] = q + 0.5 * k * (r - p + k * (2 * p - 5 * q + 4 * r - s + k * (3 * (q - r) + s - p))); } return o; });
    let pk = 0; for (const c of out) for (const v of c) pk = Math.max(pk, Math.abs(v)); for (const c of out) for (let i = 0; i < M; i++) c[i] *= 0.5 / pk;
    return { bytes: wav([out], sr).buffer, freq: f };
  }
  async load(id, arrayBuffer) {
    if (!this.ctx) { (this.pending ||= new Map()).set(id, arrayBuffer); return; }
    this.buffers.set(id, await this.ctx.decodeAudioData(arrayBuffer.slice(0))); this.ready(id);
  }
  setLevel(v) { this.level = v; if (this.main) this.main.gain.value = v; }

  // Satu bunyi pada waktu t. Node efek hanya dibuat kalau dipakai, supaya jalurnya sependek mungkin.
  note(sound, d, { t = 0, semi = 0, vel = 1, hard = 100, notes, loop = false } = {}) {
    if (!this.ctx) this.unlock();
    if (!this.ctx) return null;
    const s0 = SOUNDS[sound], rec = s0?.rec;
    if (!this.buffers.has(sound) && s0) { if (rec) { this.recording(sound); return null; } this.make(sound); }
    const buf = this.buffers.get(sound); if (!buf) return null;
    // Nada dasar set menggeser semua suara bernada bersama-sama, drum dan efek tetap.
    if (this.key && (isPro(sound) || TONAL.has(SOUNDS[sound]?.cat))) semi += this.key;
    const x = this.ctx, g = x.createGain(), nodes = [g];
    // Satu pad bisa berisi akor: tiap nada satu sumber, semuanya lewat efek yang sama.
    const tones = notes || CHORDS[d.chord] || CHORDS[''], amp = d.gain * vel * (tones.length > 1 ? 1.15 / Math.sqrt(tones.length) : 1);
    const turn = rec ? (this.turn = (this.turn || 0) + 1) : 0;
    const srcs = tones.map((n) => { const s = x.createBufferSource(), z = rec ? zoneOf(s0, semi + n, hard, turn) : { semi: semi + n }; s.buffer = rec ? buf[z.i] : buf; s.playbackRate.value = Math.pow(2, z.semi / 12); s.loop = loop; s.connect(g); return s; });
    g.gain.value = amp;
    if (d.attack) { const at = Math.max(t, x.currentTime); g.gain.setValueAtTime(0, at); g.gain.setTargetAtTime(amp, at, d.attack / 3); }
    let tail = g;
    const put = (n) => { tail.connect(n); nodes.push(n); tail = n; };
    if (d.filter) { const f = x.createBiquadFilter(), k = Math.abs(d.filter); f.type = d.filter < 0 ? 'lowpass' : 'highpass'; f.Q.value = 1.2; f.frequency.value = d.filter < 0 ? 18000 * Math.pow(120 / 18000, k) : 30 * Math.pow(6000 / 30, k); put(f); }
    if (d.pan && x.createStereoPanner) { const p = x.createStereoPanner(); p.pan.value = d.pan; put(p); }
    tail.connect(this.main);
    for (const [amt, bus] of [[d.echo, this.echo], [d.verb, this.verb]]) if (amt) { const s = x.createGain(); s.gain.value = amt; tail.connect(s).connect(bus); nodes.push(s); }
    // Pad panjang mulai dari titik acak supaya tiap nada dan tiap tekanan sedikit berbeda, seperti synth analog.
    for (const s of srcs) s.start(Math.max(t, 0), loop && endless(sound) ? Math.random() * s.buffer.duration : 0);
    const v = { srcs, g, choke: d.choke, t, release: d.release || (s0?.cat === 'Alat musik' ? 0.25 : 0) };
    this.live.add(v);
    // Nada akor bisa berbeda panjang: efek baru dilepas setelah yang terpanjang selesai.
    srcs.reduce((a, b) => (b.buffer.duration / b.playbackRate.value > a.buffer.duration / a.playbackRate.value ? b : a)).onended = () => { v.done = true; this.live.delete(v); v.onend?.(); for (const n of nodes) n.disconnect(); };
    return v;
  }
  end(v, t, fast) {
    if (!v || v.done) return;
    t = Math.max(t || 0, this.ctx.currentTime);
    const tau = fast ? 0.04 : Math.max(0.006, (v.release || 0) / 4);
    v.g.gain.setTargetAtTime(0, t, tau); for (const s of v.srcs) try { s.stop(t + tau * 8); } catch {}
  }
  play(key, d, vel, t) {
    this.stop(key, t);
    if (d.choke) for (const [k, v] of this.voices) if (v.choke === d.choke) this.stop(k, t);
    // Pad panjang yang belum selesai dibuat menyusul begitu siap, supaya layar tidak tersendat.
    // File milik pengguna baru bisa dibaca setelah sentuhan pertama, jadi berlaku juga untuknya.
    if (!this.buffers.has(d.sound) && t === undefined && (/^[uv]:/.test(d.sound) || SOUNDS[d.sound]?.rec || (this.worker && SOUNDS[d.sound]?.loop))) {
      if (d.choke) for (const [k, a] of [...this.late]) if (a[0].choke === d.choke) this.late.delete(k);
      this.late.set(key, [d, vel]); this.need([d.sound]); return;
    }
    const v = this.note(d.sound, d, { t, semi: d.pitch, vel: Math.pow(vel / 127, 1.4), hard: vel, loop: d.mode === 'toggle' || endless(d.sound) });
    if (!v) return;
    // Bunyi awalan yang berdenting sekali di atas pad, seperti suara lonceng pada synth digital.
    const hit = SOUNDS[d.sound]?.hit; if (hit) this.note(hit.sound, { ...d, attack: 0, release: 0.2, gain: d.gain * hit.gain }, { t, semi: d.pitch + hit.semi, vel: Math.pow(vel / 127, 1.4) });
    this.voices.set(key, v);
    v.onend = () => { if (this.voices.get(key) === v) this.voices.delete(key); };
  }
  stop(key, t) { this.late.delete(key); const v = this.voices.get(key); if (v) { this.voices.delete(key); this.end(v, t); } }
  // Membatalkan bunyi yang sudah dijadwalkan tetapi belum terdengar.
  cancel(key) { if (this.voices.get(key)?.t > this.now()) this.stop(key); }
  // Tombol Stop: semua berhenti cepat, termasuk pad yang sedang memudar.
  stopAll() { this.late.clear(); for (const v of this.live) this.end(v, 0, true); this.voices.clear(); }
  click(t, first) {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.value = first ? 1760 : 1175;
    g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05); o.connect(g).connect(this.clip); o.start(t); o.stop(t + 0.06);
  }
  latency() { return this.ctx ? ((this.ctx.baseLatency || 0) + (this.ctx.outputLatency || 0)) * 1000 : null; }

  // Merekam hasil akhir sebagai WAV 24-bit stereo.
  async record() {
    this.unlock(); const x = this.ctx, chunks = [], z = x.createGain(); z.gain.value = 0; let n;
    try {
      if (!this.tapReady) { const u = URL.createObjectURL(new Blob(['registerProcessor("tap",class extends AudioWorkletProcessor{process(i){const a=i[0];if(a.length)this.port.postMessage([a[0].slice(),(a[1]||a[0]).slice()]);return true}})'], { type: 'text/javascript' })); await x.audioWorklet.addModule(u); this.tapReady = true; }
      n = new AudioWorkletNode(x, 'tap', { channelCount: 2, channelCountMode: 'explicit', numberOfOutputs: 1 }); n.port.onmessage = (e) => chunks.push(e.data);
    } catch {
      // Aplikasi desktop dan Android membuka berkas lokal, dan di sana worklet tidak diizinkan.
      n = x.createScriptProcessor(4096, 2, 2); n.onaudioprocess = (e) => chunks.push([0, 1].map((c) => e.inputBuffer.getChannelData(c).slice()));
    }
    this.clip.connect(n); n.connect(z).connect(x.destination);
    const t0 = x.currentTime;
    return { seconds: () => x.currentTime - t0, stop: async () => { await new Promise((r) => setTimeout(r, 120)); this.clip.disconnect(n); n.disconnect(); z.disconnect(); return wav(chunks, x.sampleRate); } };
  }
}
// Menyambung bagian stabil sebuah rekaman menjadi putaran dengan peleburan 35 persen.
function seam(c, from, len) { const X = Math.floor(len * 0.35), N = len - X, o = new Float32Array(N); for (let i = 0; i < N; i++) { const k = i / X; o[i] = i < X ? c[from + i] * Math.sin(k * Math.PI / 2) + c[from + N + i] * Math.cos(k * Math.PI / 2) : c[from + i]; } return o; }
const chans = (b) => Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i)), top = (cs) => { let p = 1e-6; for (const c of cs) for (const v of c) p = Math.max(p, Math.abs(v)); return p; };
function pack(cs, sr, level) { const k = level / top(cs), b = new AudioBuffer({ length: cs[0].length, numberOfChannels: cs.length, sampleRate: sr }); cs.forEach((c, i) => b.getChannelData(i).set(c.map((v) => v * k))); return b; }
// MP3 menambah hening di awal. Dibuang supaya pukulan berbunyi tepat saat pad ditekan.
function trim(b, level, gate) {
  const cs = chans(b), min = top(cs) * gate; let a = 0; while (a < 4000 && a < b.length - 1 && cs.every((c) => Math.abs(c[a]) < min)) a++;
  a = Math.max(0, a - 40); return pack(cs.map((c) => { const o = c.slice(a); for (let i = 0; i < 24; i++) o[i] *= i / 24; for (let i = 1; i < 200 && i <= o.length; i++) o[o.length - i] *= i / 200; return o; }), b.sampleRate, level);
}
// Pad panjang dari rekaman: volume diratakan dulu, lalu bagian tengahnya disambung menjadi putaran.
function cycle(b, level) {
  const cs = chans(b), sr = b.sampleRate, W = Math.floor(sr * 0.25), n = Math.floor(b.length / W), e = Array.from({ length: n }, (_, k) => { let s = 1e-9; for (const c of cs) for (let i = k * W; i < (k + 1) * W; i++) s += c[i] * c[i]; return Math.sqrt(s / W); }), ref = Math.max(...e);
  const g = e.map((v) => Math.min(8, ref / v)), flat = cs.map((c) => c.map((v, i) => { const x = Math.min(n - 1.001, Math.max(0, i / W - 0.5)), k = Math.floor(x), f = x - k; return v * (g[k] * (1 - f) + g[k + 1] * f); }));
  const from = Math.floor(sr * 0.6), len = b.length - from - Math.floor(sr * 0.1); return pack(flat.map((c) => seam(c, from, len)), sr, level);
}
// Nada dasar lewat autokorelasi, 55 sampai 1100 Hz. Mengembalikan 0 kalau tidak jelas.
export function pitchOf(x, at, sr) {
  const n = Math.min(8192, Math.floor((x.length - at) / 2)), lo = Math.floor(sr / 1100), hi = Math.min(Math.ceil(sr / 55), n), r = new Float32Array(hi + 2);
  for (let lag = lo - 1; lag <= hi + 1; lag++) { let s = 0, a = 0, b = 0; for (let i = 0; i < n; i += 2) { const p = x[at + i], q = x[at + i + lag] || 0; s += p * q; a += p * p; b += q * q; } r[lag] = s / Math.sqrt(a * b + 1e-12); }
  let best = 0; for (let l = lo; l <= hi; l++) best = Math.max(best, r[l]); if (best < 0.5) return 0;
  for (let l = lo; l <= hi; l++) if (r[l] > best * 0.93 && r[l] >= r[l - 1] && r[l] >= r[l + 1]) { const d = r[l - 1] - 2 * r[l] + r[l + 1]; return sr / (l + (d ? 0.5 * (r[l - 1] - r[l + 1]) / d : 0)); }
  return 0;
}
export function wav(chunks, sr) {
  const frames = chunks.reduce((s, c) => s + c[0].length, 0), size = frames * 6, v = new DataView(new ArrayBuffer(44 + size));
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + size, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 6, true); v.setUint16(32, 6, true); v.setUint16(34, 24, true); str(36, 'data'); v.setUint32(40, size, true);
  let o = 44;
  for (const c of chunks) for (let i = 0; i < c[0].length; i++) for (const ch of c) { const s = Math.round(Math.max(-1, Math.min(1, ch[i])) * 8388607); v.setUint8(o++, s & 255); v.setUint8(o++, (s >> 8) & 255); v.setUint8(o++, (s >> 16) & 255); }
  return new Uint8Array(v.buffer);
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
  async del(id) {
    this.mem.delete(id);
    try { (await db()).transaction('samples', 'readwrite').objectStore('samples').delete(id); } catch {}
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
