// Sambungan ke Mixdeck (github.com/cloudiswhite/mixdeck) lewat MixDeck Link.
// Browser yang sama: BroadcastChannel. Perangkat lain: PeerJS dengan kode dari Mixdeck.
const PEER_JS = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';
export const codeOf = (s) => {
  s = String(s || '').trim().toLowerCase();
  const m = /(?:#deck-|#remote-mixdeck-|^mixdeck-)([a-z0-9]{4,16})\b/.exec(s) || /^([a-z0-9]{4,16})$/.exec(s.replace(/[\s-]/g, ''));
  return m ? m[1] : '';
};

export class Mixdeck {
  constructor({ onstate, onlink, onclock }) {
    Object.assign(this, { onstate, onlink, onclock, cid: Math.random().toString(36).slice(2, 12), lit: new Set(), decks: [], smp: [], seen: 0, via: '', error: '', rtt: [], code: '', wait: 1000 });
    try {
      this.bc = new BroadcastChannel('mixdeck');
      this.bc.onmessage = (e) => this.recv(e.data, 'tab');
    } catch {}
    this.say('hello');
    this.timer = setInterval(() => this.tick(), 1000);
    addEventListener('pagehide', () => this.say('bye'));
  }
  get linked() { return this.seen > 0 && performance.now() - this.seen < 6000; }
  // Kalau ada kode, hanya perangkat itu yang dikendalikan, bukan juga tab di browser ini.
  tx(m) {
    if (this.conn?.open) this.conn.send(m);
    else if (!this.code) this.bc?.postMessage(m);
  }
  say(type, data) { this.tx({ app: 'mixgrid', v: 1, type, cid: this.cid, t: Date.now(), ...data }); }
  act(id, on) { if (this.linked) this.say('act', { id, on }); }
  tick() {
    const l = this.linked;
    if (l !== this.was) { this.was = l; if (!l) { this.lit.clear(); this.onstate?.(); } this.onlink?.(); }
    this.say('ping', { at: performance.now() });
  }
  recv(m, via) {
    if (!m || typeof m !== 'object' || m.app !== 'mixdeck-dj' || (this.code && via === 'tab')) return;
    if (m.type === 'here') return this.say('hello');
    if (m.type === 'pong') {
      if (m.to !== this.cid) return;
      this.rtt.push(performance.now() - m.at); if (this.rtt.length > 20) this.rtt.shift();
    } else if (m.type === 'pads') {
      this.lit = new Set(Array.isArray(m.lit) ? m.lit.map(String) : []);
      this.smp = Array.isArray(m.smp) ? m.smp.slice(0, 8).map((s) => String(s).slice(0, 16)) : [];
      this.decks = Array.isArray(m.decks) ? m.decks.slice(0, 2).map((d) => ({ title: String(d?.title || '').slice(0, 80), bpm: +d?.bpm || 0, playing: !!d?.playing })) : [];
      this.onstate?.();
    } else if (m.type === 'clock') {
      // Ketukan deck yang sedang terdengar, dikirim Mixdeck beberapa kali per detik.
      if (m.bpm >= 40 && m.bpm <= 240 && Number.isFinite(m.beat)) this.onclock?.(+m.bpm, m.beat, (this.latency() || 0) / 1000);
    } else return;
    const was = this.linked;
    this.seen = performance.now(); this.via = via; this.error = '';
    if (!was) { this.was = true; this.onlink?.(); }
  }
  latency() { if (!this.rtt.length) return null; const s = [...this.rtt].sort((a, b) => a - b); return s[s.length >> 1] / 2; }

  async connect(code) {
    this.disconnect(true); this.code = code; this.error = ''; this.wait = 1000; this.onlink?.();
    await this.dial();
  }
  async dial() {
    const code = this.code; if (!code) return;
    clearTimeout(this.retry);
    try {
      if (!window.Peer) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = PEER_JS; s.onload = ok; s.onerror = no; document.head.append(s); });
    } catch { return this.fail('Komponen koneksi gagal dimuat. Cek internet.'); }
    if (code !== this.code) return;
    if (!this.peer || this.peer.destroyed) {
      this.peer = new window.Peer({ debug: 0, ...window.MIXDECK_PEER });
      this.peer.on('disconnected', () => { try { this.peer.reconnect(); } catch {} });
      this.peer.on('error', (e) => this.fail(e.type === 'peer-unavailable' ? 'Mixdeck dengan kode ini tidak ditemukan. Buka menu MixGrid di Mixdeck.' : 'Koneksi gagal. Cek internet, lalu tunggu sebentar.'));
    }
    const go = () => {
      if (code !== this.code) return;
      const c = this.conn = this.peer.connect('mixdeck-' + code, { metadata: { app: 'mixgrid' }, serialization: 'json', reliable: true });
      c.on('open', () => { if (this.conn === c) { this.wait = 1000; this.say('hello'); } });
      c.on('data', (m) => { if (this.conn === c) this.recv(m, 'peer'); });
      c.on('close', () => { if (this.conn === c) { this.conn = null; this.seen = 0; this.tick(); this.fail('Terputus dari Mixdeck.'); } });
    };
    if (this.peer.open) go(); else this.peer.once('open', go);
  }
  fail(text) {
    if (!this.code) return;
    this.error = text; this.onlink?.(); clearTimeout(this.retry);
    this.retry = setTimeout(() => { if (!this.conn?.open) this.dial(); }, this.wait);
    this.wait = Math.min(15000, this.wait * 1.6);
  }
  disconnect(quiet) {
    clearTimeout(this.retry); this.say('bye');
    const c = this.conn; this.conn = null; this.code = ''; this.seen = 0; this.error = ''; this.lit.clear();
    if (c) setTimeout(() => c.close(), 50);
    if (!quiet) { this.say('hello'); this.onstate?.(); this.onlink?.(); }
  }
}
