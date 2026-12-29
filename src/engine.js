// Mesin MixGrid. Urutan setiap hit: kirim MIDI dulu, lalu suara, lalu tampilan.
import { decode, locate, profileFor, defaultRole } from './devices.js';
import { endless, padColor, BANKS, PADS } from './model.js';

const TRIGGER_MS = 40;

export class Engine {
  constructor({ midi, audio, project, deck, clock, now = () => performance.now() }) {
    Object.assign(this, { midi, audio, project, deck, clock, now });
    this.bank = 0;
    this.held = new Map();      // sumber -> pad yang ditekan; aman walau bank diganti saat ditahan
    this.down = new Map();      // "bank:pad" -> { n, bytes } selama pad menyala
    this.toggled = new Set();
    this.fb = new Set();        // status dari aplikasi tujuan
    this.timers = new Map();
    this.lat = [];
    this.ledCache = new Map();
    this.on = {};               // paint, bank, ports, monitor, learn
    this.reindex();
    midi.onmessage = (port, bytes, t) => this.receive(port, bytes, t);
    midi.onchange = () => this.portsChanged();
    this.portsChanged();
  }

  emit(name, ...a) { this.on[name]?.(...a); }
  setProject(p) { this.panic(); this.project = p; if (this.clock) this.clock.project = p; this.reindex(); this.portsChanged(); }

  reindex() {
    this.fbIndex = new Map(); this.mdIndex = new Map();
    this.project.banks.forEach((b, bi) => b.pads.forEach((p, pi) => {
      if (p.md) this.mdIndex.set(p.md, [...(this.mdIndex.get(p.md) || []), `${bi}:${pi}`]);
      const k = `${p.type}:${p.ch ?? b.ch}:${p.num}`;
      if (p.type === 'note' || p.type === 'cc') this.fbIndex.set(k, [...(this.fbIndex.get(k) || []), `${bi}:${pi}`]);
    }));
  }

  role(port) { return this.project.roles[`${port.dir}:${port.name}`] || port.role || defaultRole(port, this.midi.ports.filter((p) => p.dir === 'in')); }
  portsChanged() {
    const old = this.leds || [];
    const alive = new Set(this.midi.ports.map((p) => p.id));
    this.byId = new Map(this.midi.ports.map((p) => [p.id, { port: p, role: this.role(p), profile: profileFor(p.name), learn: this.project.learn[p.name] }]));
    // Perangkat yang dicabut saat pad ditahan tidak boleh meninggalkan nada menggantung.
    for (const src of [...this.held.keys()]) if (src.startsWith('m:') && !alive.has(src.split('|')[0].slice(2))) this.release(src);
    const all = [...this.byId.values()];
    this.outs = all.filter((x) => x.role === 'app' && x.port.dir === 'out').map((x) => x.port.id);
    this.leds = all.filter((x) => x.role === 'led' && x.port.dir === 'out');
    const was = new Set(old.map((x) => x.port.id));
    for (const l of this.leds) if (!was.has(l.port.id)) {
      this.ledCache.delete(l.port.id);
      for (const m of l.profile.init?.() || []) this.midi.send(l.port.id, m);
    }
    this.emit('ports');
    this.refreshLeds(true);
  }

  receive(portId, bytes, t) {
    const x = this.byId.get(portId);
    if (!x || x.role === 'off' || bytes[0] >= 0xf0) return;
    if (x.role === 'feedback') { this.feedback(bytes); this.emit('monitor', 'in', x.port.name, bytes); return; }
    if (x.role !== 'controller') return;
    if (this.learning?.(x.port, bytes)) return;
    const hi = bytes[0] & 0xf0;
    if (hi === 0xa0) this.aftertouch(portId, bytes);
    else {
      const d = decode(x.profile, x.learn, bytes);
      if (d?.nav !== undefined) this.setBank(d.nav);
      else if (d) {
        const src = `m:${portId}|${d.key}`;
        if (d.on) { const [b, p] = locate(d.slot, d.size, this.bank); this.hit(b, p, this.curve(d.vel), src, t); }
        else this.release(src, t);
      }
    }
    this.emit('monitor', 'in', x.port.name, bytes);
  }

  curve(v) {
    const { curve, fixedVel } = this.project;
    if (curve === 'fixed') return fixedVel;
    const x = v / 127, y = curve === 'soft' ? Math.pow(x, 0.6) : curve === 'hard' ? Math.pow(x, 1.7) : x;
    return Math.max(1, Math.min(127, Math.round(y * 127)));
  }

  message(b, p, on, vel) {
    const bank = this.project.banks[b], d = bank.pads[p], ch = (d.ch ?? bank.ch) - 1;
    if (d.type === 'note') return [(on ? 0x90 : 0x80) | ch, d.num, on ? vel : 0];
    if (d.type === 'cc') return [0xb0 | ch, d.num, on ? vel : 0];
    if (d.type === 'pc') return on ? [0xc0 | ch, d.num] : null;
    return null;
  }
  out(bytes) {
    if (!bytes) return;
    for (const id of this.outs) this.midi.send(id, bytes);
    if (this.on.monitor && this.outs.length) this.emit('monitor', 'out', 'Aplikasi', bytes);
  }

  start(k, b, p, vel, t) {
    // Pesan "off" disimpan saat "on", supaya tetap cocok kalau pad diedit di tengah jalan.
    const d = this.project.banks[b].pads[p];
    if (d.md) this.deck?.act(d.md, true);
    this.out(this.message(b, p, true, vel));
    if (t !== undefined) { const ms = this.now() - t; if (ms >= 0 && ms < 1000) { this.lat.push(ms); if (this.lat.length > 200) this.lat.shift(); } }
    this.down.set(k, { n: 1, off: this.message(b, p, false, 0), md: d.md });
    if (d.sound && this.project.sound) { if (d.sound.startsWith('p:')) this.clock?.launch(k, d, vel); else this.audio?.play(k, d, vel); }
  }
  // Dipanggil sequencer dan note repeat. Suara dijadwalkan tepat, pesan MIDI dan lampu menyusul di waktunya.
  pulse(k, vel, t, len, ok) {
    const [b, p] = k.split(':').map(Number), d = this.project.banks[b].pads[p], loop = d.sound?.startsWith('p:');
    if (d.sound && !loop && this.project.sound) { this.audio.play('s:' + k, { ...d, mode: 'hold' }, vel, t); if (d.mode === 'hold' || endless(d.sound)) this.audio.stop('s:' + k, t + len); }
    const on = this.message(b, p, true, vel), off = this.message(b, p, false, 0), wait = Math.max(0, (t - this.audio.now()) * 1000);
    setTimeout(() => {
      if (ok ? !ok() : this.down.has(k)) return;
      if (d.md) this.deck?.act(d.md, true);
      this.out(on); this.emit('paint', k, true);
      setTimeout(() => { if (d.md) this.deck?.act(d.md, false); this.out(off); this.emit('paint', k, !ok && this.lit(k)); }, Math.min(60, len * 700));
    }, wait);
  }
  stop(k, fade) {
    const s = this.down.get(k);
    if (!s) return;
    this.down.delete(k);
    if (s.md) this.deck?.act(s.md, false);
    this.out(s.off);
    if (fade) { this.audio?.stop(k); this.clock?.unlaunch(k); }
  }

  hit(b, p, vel, src, t) {
    if (!(b >= 0 && b < BANKS && p >= 0 && p < PADS)) return;
    if (this.held.has(src)) this.release(src);
    const k = `${b}:${p}`, d = this.project.banks[b].pads[p];
    this.held.set(src, k);
    if (d.mode === 'toggle') {
      if (this.toggled.delete(k)) this.stop(k, true);
      else {
        // Grup choke: menyalakan satu loop mematikan loop lain di grup yang sama.
        if (d.choke) for (const o of [...this.toggled]) { const [ob, op] = o.split(':'); if (this.project.banks[ob].pads[op].choke === d.choke) { this.toggled.delete(o); this.stop(o, true); this.paint(o); } }
        this.toggled.add(k); this.start(k, b, p, vel, t);
      }
    } else if (d.mode === 'trigger') {
      clearTimeout(this.timers.get(k)); this.stop(k, false);
      this.start(k, b, p, vel, t);
      this.timers.set(k, setTimeout(() => { this.timers.delete(k); this.stop(k, false); this.paint(k); }, TRIGGER_MS));
    } else {
      const s = this.down.get(k);
      if (s) s.n++; else this.start(k, b, p, vel, t);
    }
    if (d.sound && !d.sound.startsWith('p:') && d.mode !== 'toggle') {
      this.clock?.record(k, vel);
      if (this.clock?.repeat) this.clock.roll(src, (at, len) => { this.audio.stop(k, at); this.pulse(k, vel, at, len, () => this.clock.rolls.has(src)); });
    }
    this.paint(k);
  }
  release(src) {
    const k = this.held.get(src);
    if (k === undefined) return;
    this.held.delete(src); if (this.clock?.unroll(src)) this.audio.cancel('s:' + k);
    if (!this.toggled.has(k) && !this.timers.has(k)) {
      const s = this.down.get(k);
      if (s && --s.n <= 0) this.stop(k, true);
    }
    this.paint(k);
  }
  releaseAll(prefix) { for (const s of [...this.held.keys()]) if (s.startsWith(prefix)) this.release(s); }

  aftertouch(portId, bytes) {
    const k = this.held.get(`m:${portId}|${0x90 | (bytes[0] & 15)}:${bytes[1]}`);
    const off = k && this.down.get(k)?.off;
    if (off && (off[0] & 0xf0) === 0x80) this.out([0xa0 | (off[0] & 15), off[1], bytes[2]]);
  }

  feedback(bytes) {
    const hi = bytes[0] & 0xf0, ch = (bytes[0] & 15) + 1;
    if (hi !== 0x80 && hi !== 0x90 && hi !== 0xb0) return;
    const on = hi !== 0x80 && bytes[2] > 0;
    for (const k of this.fbIndex.get(`${hi === 0xb0 ? 'cc' : 'note'}:${ch}:${bytes[1]}`) || []) {
      if (on) this.fb.add(k); else this.fb.delete(k);
      this.paint(k);
    }
  }

  lit(k) { return this.down.has(k) || this.toggled.has(k) || this.fb.has(k) || !!this.deckLit?.has(k); }
  litKeys() { return [...new Set([...this.down.keys(), ...this.toggled, ...this.fb, ...(this.deckLit || [])])]; }
  // Status dari Mixdeck: daftar id aksi yang menyala.
  deckState(ids) {
    const old = this.deckLit || new Set();
    this.deckLit = new Set([...ids].flatMap((id) => this.mdIndex.get(id) || []));
    for (const k of new Set([...old, ...this.deckLit])) if (old.has(k) !== this.deckLit.has(k)) this.paint(k);
  }
  paint(k) { this.emit('paint', k, this.lit(k)); this.refreshLeds(); }
  setBank(b) {
    if (b === this.bank || !(b >= 0 && b < BANKS)) return;
    this.bank = b; this.emit('bank', b); this.refreshLeds();
  }

  panic() {
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear(); this.held.clear(); this.toggled.clear();
    for (const k of [...this.down.keys()]) this.stop(k, true);
    for (let c = 0; c < 16; c++) this.out([0xb0 | c, 123, 0]);
    this.fb.clear(); this.clock?.stopAll(); this.audio?.stopAll();
    this.emit('repaint'); this.refreshLeds();
  }

  refreshLeds(force) {
    if (force) this.ledCache.clear();
    if (this.ledQueued || !this.leds?.length) return;
    this.ledQueued = true;
    queueMicrotask(() => { this.ledQueued = false; this.drawLeds(); });
  }
  drawLeds() {
    for (const { port, profile } of this.leds) {
      const learn = this.project.learn[port.name] || Object.entries(this.project.learn).find(([n]) => defaultRole(port, [{ name: n }]) === 'led')?.[1];
      let cache = this.ledCache.get(port.id);
      if (!cache) this.ledCache.set(port.id, cache = new Map());
      const put = (slot, sig, make) => { if (cache.get(slot) !== sig) { cache.set(slot, sig); this.midi.send(port.id, make()); } };
      if (learn && Object.keys(learn).length) {
        const wide = Object.values(learn).some((s) => s > 15 && s < 64);
        for (const [key, slot] of Object.entries(learn)) {
          const [st, n] = key.split(':').map(Number);
          const on = slot >= 64 ? slot - 64 === this.bank : this.lit(locate(slot, wide ? 64 : 16, this.bank).join(':'));
          put(key, on, () => [st, n, on ? 127 : 0]);
        }
      } else if (profile.led) for (let s = 0; s < profile.size; s++) {
        const [b, p] = locate(s, profile.size, this.bank), k = `${b}:${p}`, lit = this.lit(k);
        const d = this.project.banks[b].pads[p], off = d.type === 'none' && !d.sound;
        const c = padColor(this.project, d, p).map((v) => (off ? 0 : lit ? Math.min(255, v + 90) : Math.round(v * 0.22)));
        put(s, `${lit}${off}${c}`, () => profile.led(s, c, lit, off));
      }
    }
  }
  shutdown() { this.panic(); for (const l of this.leds) for (const m of l.profile.exit?.() || []) this.midi.send(l.port.id, m); }
  latency() {
    if (!this.lat.length) return null;
    const s = [...this.lat].sort((a, b) => a - b);
    return { median: s[s.length >> 1], p95: s[Math.min(s.length - 1, Math.floor(s.length * 0.95))], n: s.length };
  }
}
