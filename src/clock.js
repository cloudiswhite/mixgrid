// Jam musik, loop pola, note repeat, metronom, dan step sequencer.
// Semua dijadwalkan 120 ms ke depan memakai jam audio, jadi ketukan tidak goyah saat layar sibuk.
import { LOOPS } from './sounds.js';
const AHEAD = 0.12;
const mod = (a, n) => ((a % n) + n) % n;

export class Clock {
  // audio: { now(), hit(sound, time, opts), channel... }, fx: { pulse(k, vel, time), step(n, time), held() }
  constructor({ audio, project, on }) {
    Object.assign(this, { audio, project, on, bpm: project.bpm, t0: 0, next: 0, playing: false, rec: false, metro: false, repeat: 0, loops: new Map(), rolls: new Map(), follow: null, running: false });
  }
  beat(t = this.audio.now()) { return (t - this.t0) * this.bpm / 60; }
  time(beat) { return this.t0 + beat * 60 / this.bpm; }
  get idle() { return !this.playing && !this.loops.size && !this.rolls.size && !this.metro; }
  get steps() { return this.project.seq.bars * 16; }

  setBpm(bpm) {
    bpm = Math.min(240, Math.max(40, bpm)); if (!Number.isFinite(bpm) || bpm === this.bpm) return;
    const t = this.audio.now(), b = this.beat(t); this.bpm = bpm; this.t0 = t - b * 60 / bpm;
    this.audio.tempo?.(bpm); this.on.tempo?.();
  }
  // Menyamakan fase dengan Mixdeck. Selisih kecil digeser halus, selisih besar langsung dilompati.
  sync(bpm, beat, delay = 0) {
    this.follow = performance.now(); this.setBpm(bpm);
    const target = beat + delay * bpm / 60; let e = mod(target - this.beat() + 2, 4) - 2;
    if (Math.abs(e) < 0.002) return;
    if (Math.abs(e) < 0.2) e *= 0.35;
    this.t0 -= e * 60 / this.bpm;
    if (Math.abs(e) >= 0.2) this.next = Math.ceil(this.beat() * 4 + 0.05);
  }
  get following() { return this.follow !== null && performance.now() - this.follow < 3000; }

  wake() {
    if (!this.running) {
      this.running = true;
      if (!this.following) { this.t0 = this.audio.now() + 0.03; this.next = 0; } else this.next = Math.ceil(this.beat() * 4 + 0.05);
      this.on.run?.(true);
    }
  }
  rest() { if (this.idle && this.running) { this.running = false; this.on.run?.(false); this.on.step?.(-1); } }
  play(on = !this.playing) { if (on === this.playing) return; if (on) this.wake(); this.playing = on; if (!on) this.rec = false; this.origin = on ? this.boundary() : 0; if (!on) this.rest(); else this.tick(); this.on.state?.(); }
  // Langkah 1/16 berikutnya yang jatuh di batas peluncuran (langsung, ketukan, atau bar).
  boundary(q = this.project.launch) { const g = q * 4 || 1; return Math.ceil(this.next / g) * g; }

  launch(key, d, vel) {
    const def = LOOPS[d.sound]; if (!def) return;
    this.wake(); this.loops.set(key, { def, d, vel, from: this.boundary(), to: Infinity, last: [] }); this.tick();
  }
  unlaunch(key, now) {
    const l = this.loops.get(key); if (!l) return;
    if (now || this.boundary() <= l.from) { this.cut(l); this.loops.delete(key); this.rest(); } else l.to = this.boundary();
  }
  cut(l, t) { for (const v of l.last) this.audio.end(v, t); l.last = []; }

  // Note repeat: mengulang pad yang ditahan sesuai kisi. division dalam langkah 1/16.
  roll(key, fire) { this.wake(); const g = this.repeat; this.rolls.set(key, { fire, at: Math.floor(this.beat() * 4 / g + 1.25) * g, g }); }
  unroll(key) { const had = this.rolls.delete(key); if (had) this.rest(); return had; }
  setMetro(on) { if (on) this.wake(); this.metro = on; if (on) this.tick(); else this.rest(); this.on.state?.(); }

  swing(step) { return step & 1 ? this.project.seq.swing * 15 / this.bpm * 0.5 : 0; }
  tick() {
    if (!this.running) return;
    const lim = this.audio.now() + AHEAD;
    // Setelah terhenti lama (misalnya phone dikunci) jangan memainkan semua langkah yang tertinggal.
    if (this.time(this.next / 4) < this.audio.now() - 0.05) this.next = Math.ceil(this.beat() * 4);
    while (this.time(this.next / 4) < lim) { this.step(this.next, this.time(this.next / 4) + this.swing(this.next)); this.next++; }
    for (const r of this.rolls.values()) { while (this.time(r.at / 4) < this.audio.now() - 0.05) r.at += r.g; while (this.time(r.at / 4) < lim - 0.06) { r.fire(this.time(r.at / 4), r.g * 15 / this.bpm); r.at += r.g; } }
  }
  step(n, t) {
    const len = 15 / this.bpm;
    for (const [key, l] of this.loops) {
      if (n >= l.to) { this.cut(l, t); this.loops.delete(key); continue; }
      if (n < l.from) continue;
      l.def.tracks.forEach((tr, i) => {
        // Loop selalu sejajar dengan bar, bukan dengan saat ditekan.
        const s = tr.steps[mod(n, tr.steps.length)]; if (!s) return;
        if (tr.mono && l.last[i]) this.audio.end(l.last[i], t);
        l.last[i] = this.audio.note(tr.sound, l.d, { t, semi: tr.mono ? (Array.isArray(s[0]) ? 0 : s[0]) + l.d.pitch : 0, notes: Array.isArray(s[0]) ? s[0] : undefined, hard: l.vel * s[1], vel: s[1] * tr.gain * Math.pow(l.vel / 127, 1.4) });
      });
    }
    if (this.metro && n % 4 === 0) this.audio.click(t, mod(n, 16) === 0);
    if (this.playing && n >= this.origin) {
      const s = mod(n, this.steps);
      for (const [k, row] of Object.entries(this.project.seq.tracks)) if (row[s] && !(this.fresh?.k === k && this.fresh.n === n)) this.on.pulse(k, row[s], t, len);
      this.on.step?.(s, t);
    }
    this.rest();
  }
  // Merekam pukulan ke langkah terdekat. Langkah yang baru direkam tidak dibunyikan dua kali.
  record(k, vel, t = this.audio.now()) {
    if (!this.rec || !this.playing) return false;
    const n = Math.round(this.beat(t) * 4), row = this.project.seq.tracks[k] ||= Array(64).fill(0);
    row[mod(n, this.steps)] = vel; if (n >= this.next) this.fresh = { k, n };
    this.on.rec?.(k);
    return true;
  }
  stopAll() { for (const l of this.loops.values()) this.cut(l); this.loops.clear(); this.rolls.clear(); this.playing = this.rec = this.metro = false; this.rest(); this.on.state?.(); }
}
