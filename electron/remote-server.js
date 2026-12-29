// Server lokal untuk mode phone dan tablet. Mati secara bawaan, memakai kode acak setiap dinyalakan.
const http = require('http'), os = require('os'), crypto = require('crypto');
const { WebSocketServer } = require('ws');

function addresses() {
  const all = Object.entries(os.networkInterfaces()).flatMap(([name, l]) => l.filter((a) => a.family === 'IPv4' && !a.internal).map((a) => ({ name, ip: a.address })));
  const score = (a) => (/^(en|eth|wl|wi-?fi|ethernet)/i.test(a.name) ? 0 : 1) + (/virtual|vEthernet|docker|vmnet|utun|tailscale/i.test(a.name) ? 5 : 0) + (a.ip.startsWith('169.254') ? 3 : 0);
  return all.sort((a, b) => score(a) - score(b)).map((a) => a.ip);
}

function startRemote({ html, onEvent, port = 7788, host = '0.0.0.0' }) {
  const key = Array.from(crypto.randomBytes(8), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
  const bad = new Map(), clients = new Map();
  let next = 1;
  const allowed = (req) => {
    const ip = req.socket.remoteAddress;
    if ((bad.get(ip) || 0) >= 20) return false;
    const k = new URL(req.url, 'http://x').searchParams.get('k') || '';
    const ok = k.length === key.length && crypto.timingSafeEqual(Buffer.from(k.padEnd(8).slice(0, 8)), Buffer.from(key));
    if (!ok) bad.set(ip, (bad.get(ip) || 0) + 1);
    return ok;
  };
  const server = http.createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    if (path !== '/') { res.writeHead(404); return res.end(); }
    if (!allowed(req)) { res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('Kode tidak cocok. Pindai ulang kode QR di MixGrid.'); }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
    res.end(html());
  });
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false });
  server.on('upgrade', (req, sock, head) => {
    const origin = req.headers.origin;
    if ((origin && origin !== `http://${req.headers.host}`) || clients.size >= 8) return sock.destroy();
    if (!allowed(req)) return wss.handleUpgrade(req, sock, head, (ws) => ws.close(4001, 'kode'));
    wss.handleUpgrade(req, sock, head, (ws) => {
      const id = next++;
      sock.setNoDelay(true); clients.set(id, ws); onEvent('open', id);
      ws.on('message', (d) => onEvent('msg', id, d.toString()));
      ws.on('error', () => {});
      ws.on('close', () => { clients.delete(id); onEvent('close', id); });
    });
  });
  const api = {
    key, server,
    send(id, text) { for (const [i, ws] of clients) if ((id === null || i === id) && ws.readyState === 1) ws.send(text); },
    stop() { for (const ws of clients.values()) ws.terminate(); server.close(); },
  };
  return new Promise((ok, no) => {
    server.once('error', (e) => { if (e.code === 'EADDRINUSE' && port) server.listen(0, host); else no(e); });
    server.on('listening', () => { api.port = server.address().port; api.urls = addresses().map((ip) => `http://${ip}:${api.port}/?k=${key}`); ok(api); });
    server.listen(port, host);
  });
}
module.exports = { startRemote };
