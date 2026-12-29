// Mode nirkabel: phone atau tablet menjadi pad untuk MixGrid di komputer.
export class RemoteEngine {
  constructor(url, on) {
    Object.assign(this, { url, on, bank: 0, held: new Map(), litSet: new Set(), lat: [], outs: [], id: 0, wait: 300 });
    this.open();
  }
  emit(name, ...a) { this.on[name]?.(...a); }
  open() {
    const ws = this.ws = new WebSocket(this.url);
    ws.onopen = () => { this.wait = 300; this.ping = setInterval(() => this.tx(['?', performance.now()]), 1000); };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m[0] === 'project') { this.project = m[1]; this.emit('project', m[1]); this.emit('link', true); }
      else if (m[0] === 'lit') { this.litSet = new Set(m[1]); this.emit('repaint'); }
      else if (m[0] === 'p') { if (m[2]) this.litSet.add(m[1]); else this.litSet.delete(m[1]); this.emit('paint', m[1], this.lit(m[1])); }
      else if (m[0] === '!') { this.lat.push(performance.now() - m[1]); if (this.lat.length > 20) this.lat.shift(); this.emit('stats'); }
    };
    ws.onclose = (e) => {
      clearInterval(this.ping); this.held.clear(); this.emit('link', false, e.code);
      if (e.code !== 4001) { setTimeout(() => this.open(), this.wait); this.wait = Math.min(5000, this.wait * 2); }
    };
  }
  tx(m) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  hit(b, p, vel, src) { const k = `${b}:${p}`; this.held.set(src, k); this.tx(['h', src, b, p, vel]); this.emit('paint', k, true); }
  release(src) { const k = this.held.get(src); if (!k) return; this.held.delete(src); this.tx(['r', src]); this.emit('paint', k, this.lit(k)); }
  releaseAll(prefix) { for (const s of [...this.held.keys()]) if (s.startsWith(prefix)) this.release(s); }
  lit(k) { return this.litSet.has(k) || [...this.held.values()].includes(k); }
  setBank(b) { this.bank = b; this.emit('bank', b); }
  panic() { this.held.clear(); this.tx(['panic']); }
  latency() { if (!this.lat.length) return null; const s = [...this.lat].sort((a, b) => a - b); return { median: s[s.length >> 1] / 2, n: s.length }; }
}

// Sisi komputer: menerapkan pesan dari phone ke mesin utama.
export function hostRemote(engine, native, view) {
  const clients = new Set();
  const all = (m) => native.remoteSend(null, JSON.stringify(m));
  native.onRemote((type, id, text) => {
    const pre = `r:${id}:`;
    if (type === 'open') {
      clients.add(id);
      native.remoteSend(id, JSON.stringify(['project', view()]));
      native.remoteSend(id, JSON.stringify(['lit', engine.litKeys()]));
    } else if (type === 'close') { clients.delete(id); engine.releaseAll(pre); }
    else {
      let m; try { m = JSON.parse(text); } catch { return; }
      if (!Array.isArray(m)) return;
      if (m[0] === 'h' && Number.isInteger(m[2]) && Number.isInteger(m[3])) engine.hit(m[2], m[3], Math.max(1, Math.min(127, m[4] | 0)), pre + String(m[1]).slice(0, 24), performance.now());
      else if (m[0] === 'r') engine.release(pre + String(m[1]).slice(0, 24));
      else if (m[0] === 'panic') engine.panic();
      else if (m[0] === '?') native.remoteSend(id, JSON.stringify(['!', m[1]]));
    }
    api.onclients?.(clients.size);
  });
  const api = {
    clients,
    paint: (k, on) => { if (clients.size) all(['p', k, on]); },
    repaint: () => { if (clients.size) all(['lit', engine.litKeys()]); },
    project: () => { if (clients.size) all(['project', view()]); },
  };
  return api;
}
