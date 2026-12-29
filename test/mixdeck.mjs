// Uji bersama Mixdeck asli: node test/mixdeck.mjs <folder repo mixdeck>. PeerJS memakai server lokal.
import puppeteer from 'puppeteer-core';
import { PeerServer } from 'peer';
import { template } from '../src/templates.js';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import assert from 'node:assert/strict';
const root = path.resolve(process.argv[2]), shots = '/tmp/shots2'; fs.mkdirSync(shots, { recursive: true });
const type = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const web = http.createServer((q, r) => { const u = decodeURIComponent(new URL(q.url, 'http://x').pathname); let f = u.startsWith('/mixdeck/') ? path.join(root, u.slice(8)) : path.join(process.cwd(), u.replace(/^\/mixgrid/, '')); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': type[path.extname(f)] || 'application/octet-stream' }); r.end(u === '/mixdeck/' && d ? String(d).replace('const MG={', 'window.__decks=decks;const MG={') : d); }); }).listen(8123);
const ps = PeerServer({ port: 9123, host: '127.0.0.1', path: '/' });
const br = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
const errors = [], sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lib = { 'peerjs@1.5.5/dist/peerjs.min.js': 'node_modules/peerjs/dist/peerjs.min.js', 'qrcode-generator@1.4.4/qrcode.js': fs.existsSync('node_modules/qrcode-generator/qrcode.js') ? 'node_modules/qrcode-generator/qrcode.js' : 'node_modules/qrcode-generator/dist/qrcode.js' };
async function page(ctx, url, w, h, touch) {
  const p = await ctx.newPage(); await p.setViewport({ width: w, height: h, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
  p.on('pageerror', (e) => errors.push(url + ' ' + e.message));
  await p.evaluateOnNewDocument(() => { window.MIXDECK_PEER = { host: 'localhost', port: 9123, path: '/', secure: false, config: { iceServers: [] } }; });
  await p.evaluateOnNewDocument((s) => { if (location.pathname.startsWith('/mixgrid/')) localStorage.mixgrid ||= s; }, JSON.stringify(template('mixdeck')));
  await p.setRequestInterception(true);
  p.on('request', (q) => { const k = Object.keys(lib).find((k) => q.url().includes(k)); if (k) q.respond({ contentType: 'text/javascript', body: fs.readFileSync(lib[k]) }); else if (/^(http:\/\/localhost|data:|blob:)/.test(q.url())) q.continue(); else q.abort(); });
  await p.goto(url, { waitUntil: 'domcontentloaded' }); return p;
}
const laptop = await br.createBrowserContext(), phone = await br.createBrowserContext();
const dj = await page(laptop, 'http://localhost:8123/mixdeck/', 1280, 800, false);
await sleep(500); await dj.mouse.click(5, 795);
await dj.evaluate(() => { const b = [...document.querySelectorAll('button')].find((b) => /LIBRARY|PUSTAKA/i.test(b.textContent)); b?.click(); }); await sleep(400);
for (const d of [0, 1]) { await dj.evaluate((d) => { const b = [...document.querySelectorAll(`#list .ld[data-d="${d}"]`)]; b[d].click(); }, d); await sleep(300); await dj.evaluate(() => { if (!document.querySelector('.layer.on')) [...document.querySelectorAll('button')].find((b) => /LIBRARY|PUSTAKA/i.test(b.textContent))?.click(); }); }
await dj.waitForFunction(() => [...document.querySelectorAll('.bpm')].slice(0, 2).every((e) => /\d/.test(e.textContent)), { timeout: 40000 });
await dj.evaluate(() => document.querySelector('.layer.on .x')?.click()); await dj.bringToFront();

const press = async (p, bank, slot, on) => { await p.evaluate((bank, slot, on) => { const g = document.querySelector('#grid'); if (on && bank !== null) document.querySelector(`[data-bank="${bank}"]`).click(); const el = on ? document.querySelector(`[data-slot="${slot}"]`) : window; const b = document.querySelector(`[data-slot="${slot}"]`).getBoundingClientRect(); el.dispatchEvent(new PointerEvent(on ? 'pointerdown' : 'pointerup', { pointerId: 50 + slot, bubbles: true, cancelable: true, clientX: b.x + 5, clientY: b.y + 5 })); }, bank, slot, on); };
const tap = async (p, bank, slot) => { await press(p, bank, slot, true); await sleep(60); await press(p, bank, slot, false); await sleep(250); };
const lit = (p, k) => p.$eval(`[data-k="${k}"]`, (e) => e.classList.contains('lit'));
const playing = () => dj.$$eval('.ply', (e) => e.slice(0, 2).map((x) => x.classList.contains('on')));
// Ketukan MixGrid dibandingkan dengan ketukan deck, keduanya dibaca pada saat yang sama lewat jam yang sama.
async function beatSync(p, via) {
  await tap(p, 4, 0); await sleep(3500);
  assert.match(await p.$eval('#tempo', (e) => e.textContent), /ikut Mixdeck/, via);
  const bpm = await dj.evaluate(() => __decks[0].bpmEff()), shown = await p.$eval('#tempo b', (e) => +e.textContent.replace(',', '.')); assert.ok(Math.abs(bpm - shown) < 0.1, `${via} ${bpm} ${shown}`);
  const err = []; for (let i = 0; i < 12; i++) {
    const g = await p.evaluate(() => [Date.now(), window.__mg.clock.beat()]), d = await dj.evaluate(() => [Date.now(), (__decks[0].pos() - __decks[0].grid) * __decks[0].bpm / 60]);
    const e = (((d[1] - (d[0] - g[0]) / 60000 * bpm - g[1]) % 4) + 6) % 4 - 2; err.push(e * 60000 / bpm); await sleep(130);
  }
  console.log(via, 'BPM', bpm.toFixed(2), 'selisih ketukan ms', err.map((x) => x.toFixed(1)).join(' ')); err.sort((a, b) => Math.abs(a) - Math.abs(b)); assert.ok(Math.abs(err[6]) < 15, 'selisih ketukan');
  await tap(p, 4, 0);
}
async function drive(p, via) {
  await p.waitForFunction(() => document.querySelector('#chipText').textContent === 'Mixdeck', { timeout: 15000 });
  await tap(p, 4, 0); assert.deepEqual(await playing(), [true, false], via + ' play A'); assert.ok(await lit(p, '4:0'));
  await tap(p, 1, 2); assert.ok(await lit(p, '1:2'), via + ' hot cue tersimpan'); // cue 3 deck A
  await p.evaluate(() => document.querySelector('[data-bank="2"]').click()); await tap(p, 2, 4); assert.ok(await lit(p, '2:4'), via + ' loop 4 ketuk'); await tap(p, 2, 4); assert.ok(!(await lit(p, '2:4')));
  const eq = () => dj.$eval('[data-mid=loA]', (e) => e.getAttribute('aria-valuenow') ?? e.outerHTML.slice(0, 600));
  const before = await eq(); await press(p, 4, 4, true); await sleep(150); assert.notEqual(await eq(), before, via + ' kill low'); await press(p, 4, 4, false); await sleep(150); assert.equal(await eq(), before);
  await tap(p, 3, 0); assert.ok(!(await lit(p, '3:0')), via + ' stem vokal mati'); await tap(p, 3, 0);
  assert.ok(await dj.evaluate(() => !document.querySelector('.pm .on') || document.querySelector('.pm .on').dataset.m === 'cue'), 'mode pad di layar Mixdeck tidak berubah');
  await tap(p, 7, 0); await tap(p, 7, 12); assert.ok(await lit(p, '7:12'), via + ' efek nyala'); await tap(p, 7, 12);
  await p.evaluate(() => document.querySelector('[data-bank="5"]').click()); await sleep(100); assert.equal(await p.$eval('[data-slot="0"] b', (e) => e.textContent), 'Horn');
  await tap(p, 4, 0); assert.deepEqual(await playing(), [false, false]);
}
// 1. Tab lain di browser yang sama
const tab = await page(laptop, 'http://localhost:8123/mixgrid/', 1180, 820, true);
await drive(tab, 'tab'); await beatSync(tab, 'tab'); await tab.click('nav [data-mode="link"]'); await sleep(1500); await tab.screenshot({ path: shots + '/tab-link.png' });
console.log('tab', await tab.$eval('#stat', (e) => e.textContent)); await tab.close();
// 2. Phone lewat kode QR
await dj.bringToFront(); await dj.click('#bMg'); await dj.waitForSelector('#mgQr svg', { timeout: 10000 }); await sleep(300); await dj.screenshot({ path: shots + '/mixdeck-qr.png' });
assert.equal(await dj.$eval('#mgOpen', (e) => e.href), 'http://localhost:8123/mixgrid/');
const code = await dj.$eval('#mgCode', (e) => e.value); assert.match(code, /^[a-z0-9]{6,10}$/); await dj.evaluate(() => document.querySelector('#mgl .x').click());
const ph = await page(phone, `http://localhost:8123/mixgrid/#deck-${code}`, 390, 844, true);
await drive(ph, 'phone'); await beatSync(ph, 'phone'); await ph.click('nav [data-mode="link"]'); await sleep(1500); await ph.screenshot({ path: shots + '/phone-link.png' });
console.log('phone', await ph.$eval('#stat', (e) => e.textContent));
{ const p95 = await ph.$eval('#stat', (e) => +/([\d,]+) ms \(p95/.exec(e.textContent)[1].replace(',', '.')); assert.ok(p95 < 20, 'ketukan pertama tidak boleh terlambat: ' + p95); }
// Phone menghilang saat kill ditahan: EQ harus kembali.
const eq = () => dj.$eval('[data-mid=loA]', (e) => e.getAttribute('aria-valuenow') ?? e.outerHTML.slice(0, 600)); const e0 = await eq();
await press(ph, 4, 4, true); await sleep(200); assert.notEqual(await eq(), e0); await ph.close(); await sleep(1000); let ok = false; for (let i = 0; i < 9 && !ok; i++) { ok = (await eq()) === e0; await sleep(1000); } assert.ok(ok, 'kill dilepas saat phone putus');
// Kode salah tidak mengendalikan apa pun
const bad = await page(await br.createBrowserContext(), 'http://localhost:8123/mixgrid/#deck-salah999', 390, 844, true); await sleep(2500);
assert.equal(await bad.$eval('#chipText', (e) => e.textContent), 'Mencari Mixdeck');
await br.close(); web.close(); console.log('galat halaman:', errors); assert.deepEqual(errors, []); console.log('SEMUA LULUS'); process.exit();
