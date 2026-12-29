// Uji di Chrome sungguhan dengan perangkat MIDI tiruan, termasuk mode nirkabel lewat server asli.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { startRemote } = createRequire(import.meta.url)('../electron/remote-server.js');
const shots = process.argv[2] || '/tmp/shots'; fs.mkdirSync(shots, { recursive: true });
const br = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const mock = () => {
  const mk = (id, name, type) => ({ id, name, type, state: 'connected', send(b) { window.__out.push([name, performance.now(), ...b]); } });
  window.__out = [];
  const I = [mk('1', 'MPD218', 'input'), mk('2', 'LPX MIDI Out', 'input'), mk('3', 'loopMIDI Port', 'input')], O = [mk('4', 'LPX MIDI In', 'output'), mk('5', 'loopMIDI Port 1', 'output')];
  window.__rx = (n, ...b) => I.find((p) => p.name === n).onmidimessage({ data: Uint8Array.from(b), timeStamp: performance.now() });
  navigator.requestMIDIAccess = async () => ({ inputs: new Map(I.map((p) => [p.id, p])), outputs: new Map(O.map((p) => [p.id, p])) });
};
const errors = [];
const open = async (w, h, url = 'file://' + process.cwd() + '/dist/index.html', touch = true, pre = mock) => {
  const p = await (await br.createBrowserContext()).newPage();
  p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.setViewport({ width: w, height: h, deviceScaleFactor: 2, hasTouch: touch, isMobile: touch });
  if (pre) await p.evaluateOnNewDocument(pre);
  await p.goto(url); await new Promise((r) => setTimeout(r, 300)); return p;
};
const fits = async (p, tag) => { const r = await p.evaluate(() => {
  const bad = []; if (document.documentElement.scrollWidth > innerWidth) bad.push('lebar');
  for (const s of ['#nav button', '#banks button', '.pad', '#stop', '#chip', '#panel button', '#panel input', '#panel select']) for (const e of document.querySelectorAll(s)) { const b = e.getBoundingClientRect(); if (b.width && (b.right > innerWidth + 1 || b.left < -1)) bad.push(s); }
  const g = document.querySelector('#grid').getBoundingClientRect(); if (g.height && g.bottom > innerHeight) bad.push('grid'); return bad; }); assert.deepEqual(r, [], tag); };

const p = await open(390, 844);
const out = () => p.evaluate(() => window.__out.filter((m) => m[0].startsWith('loop')).map((m) => m.slice(2)));
await fits(p, 'phone'); await p.screenshot({ path: shots + '/phone-main.png' });
// Multi-touch: dua pad ditekan bersamaan, lalu dilepas satu per satu.
const c = await p.createCDPSession();
const at = (i) => p.$eval(`[data-slot="${i}"]`, (e) => { const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; });
await p.evaluate(() => document.querySelector('[data-bank="1"]').click());
const A = { ...(await at(0)), id: 1 }, B = { ...(await at(9)), id: 2 };
await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [A] }); await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [A, B] });
assert.equal(await p.$$eval('.pad.lit', (e) => e.length), 2); await p.screenshot({ path: shots + '/phone-touch.png' });
await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [B] }); assert.equal(await p.$$eval('.pad.lit', (e) => e.length), 1);
await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
assert.deepEqual((await out()).map((m) => m[0]), [0x91, 0x91, 0x81, 0x81]);
// Status dari aplikasi menyalakan pad dan LED Launchpad.
await p.evaluate(() => { window.__out.length = 0; window.__rx('loopMIDI Port', 0x91, 48, 127); }); await new Promise((r) => setTimeout(r, 50));
assert.ok(await p.$eval('[data-k="1:0"]', (e) => e.classList.contains('lit'))); assert.ok(await p.evaluate(() => window.__out.some((m) => m[0].startsWith('LPX')))); assert.equal((await out()).length, 0);
await p.evaluate(() => window.__rx('loopMIDI Port', 0x91, 48, 0));
// Latensi: 2000 hit dari controller sampai pesan dikirim ke aplikasi.
const lat = await p.evaluate(async () => { const r = []; for (let i = 0; i < 2000; i++) { const n = 36 + (i % 16), l = window.__out.length, t = performance.now(); window.__rx('MPD218', 0x99, n, 100); r.push(window.__out[l][1] - t); window.__rx('MPD218', 0x89, n, 0); if (i % 50 === 0) await new Promise(requestAnimationFrame); } r.sort((a, b) => a - b); return { median: r[1000], p99: r[1980], max: r[1999] }; });
console.log('latensi proses (ms)', lat);
const n = await out(); assert.equal(n.filter((m) => m[0] === 0x91).length, 2000); assert.equal(n.filter((m) => m[0] === 0x81).length, 2000);
for (const m of ['edit', 'link', 'look']) { await p.click(`[data-mode="${m}"]:not(#app)`); await fits(p, m); await p.screenshot({ path: `${shots}/phone-${m}.png` }); }
// Ubah nama yang berisi HTML: harus tampil sebagai teks.
await p.click('nav [data-mode="edit"]'); await p.$eval('#eName', (e) => { e.value = '<img src=x>'; e.dispatchEvent(new Event('change', { bubbles: true })); });
assert.equal(await p.$eval('#grid', (e) => e.querySelectorAll('img').length), 0); await p.click('[data-do="undo"]'); assert.equal(await p.$eval('#eName', (e) => e.value), 'Cue A1');
// Ajari pad.
await p.click('nav [data-mode="link"]'); await p.click('[data-learn="i:1"]'); await p.click('[data-size="8"]'); await p.screenshot({ path: shots + '/phone-learn.png' });
await p.evaluate(() => { for (let i = 0; i < 8; i++) window.__rx('MPD218', 0xb0, 20 + i, 127); }); await p.click('[data-l="done"]');
await p.evaluate(() => { window.__out.length = 0; window.__rx('MPD218', 0xb0, 23, 90); window.__rx('MPD218', 0xb0, 23, 0); }); assert.deepEqual(await out(), [[0x91, 51, 90], [0x81, 51, 0]]);
await new Promise((r) => setTimeout(r, 400)); await p.reload(); await new Promise((r) => setTimeout(r, 300)); assert.ok(await p.evaluate(() => localStorage.mixgrid.includes('176:23')));

for (const [w, h, t] of [[844, 390, 'landscape'], [820, 1180, 'tablet'], [1180, 820, 'tablet-lebar'], [360, 640, 'kecil']]) {
  const q = await open(w, h); await fits(q, t); await q.screenshot({ path: `${shots}/${t}.png` });
  await q.click('nav [data-mode="edit"]'); await fits(q, t + ' edit'); await q.screenshot({ path: `${shots}/${t}-edit.png` });
  if (w === 1180) { await q.click('nav [data-mode="look"]'); await q.click('[data-seg="view"] [data-v="8"]'); await q.click('[data-theme-id="stage"]'); await fits(q, 'g8'); await q.screenshot({ path: `${shots}/tablet-8x8.png` }); }
  await q.close();
}

// Mode nirkabel: halaman komputer + server asli + phone.
let hostPage, srv;
srv = await startRemote({ html: () => fs.readFileSync('dist/index.html'), host: '127.0.0.1', port: 0, onEvent: (...a) => hostPage?.evaluate((x) => window.__remote(...x), a) });
hostPage = await (await br.createBrowserContext()).newPage(); hostPage.on('pageerror', (e) => errors.push(e.message));
await hostPage.exposeFunction('__send', (id, t) => srv.send(id, t)); await hostPage.evaluateOnNewDocument(mock);
await hostPage.evaluateOnNewDocument(() => { window.mixgridNative = { platform: 'win32', virtual: false, onMessage() {}, remoteStart: async () => ({ urls: ['http://192.168.1.20:7788/?k=abcd2345'] }), remoteStop: async () => {}, remoteSend: (i, t) => window.__send(i, t), onRemote: (f) => { window.__remote = f; }, save: async () => true, installMixxx: async () => null }; });
await hostPage.setViewport({ width: 1280, height: 860 }); await hostPage.goto('file://' + process.cwd() + '/dist/index.html');
await hostPage.click('nav [data-mode="link"]'); await hostPage.click('[data-do="remote-on"]'); await hostPage.waitForSelector('.qr svg'); await hostPage.screenshot({ path: shots + '/desktop-link.png' });
const base = `http://127.0.0.1:${srv.port}/`;
assert.equal((await fetch(base)).status, 403); assert.equal((await fetch(base + '?k=salah123')).status, 403);
const r = await open(390, 844, `${base}?k=${srv.key}`, true, null); await r.waitForFunction(() => document.querySelector('#chipText').textContent === 'Terhubung');
await r.evaluate(() => document.querySelector('[data-bank="1"]').click());
const rc = await r.createCDPSession(), pt = await r.$eval('[data-slot="0"]', (e) => { const b = e.getBoundingClientRect(); return { x: b.x + 20, y: b.y + 20 }; });
await rc.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt] }); await new Promise((s) => setTimeout(s, 150)); await r.screenshot({ path: shots + '/remote.png' });
const ho = () => hostPage.evaluate(() => window.__out.filter((m) => m[0].startsWith('loop')).map((m) => m.slice(2)));
assert.deepEqual(await ho(), [[0x91, 48, 110]]);
await r.close(); await new Promise((s) => setTimeout(s, 200)); assert.deepEqual((await ho()).at(-1), [0x81, 48, 0], 'koneksi putus harus melepas nada');
srv.stop(); await br.close(); assert.deepEqual(errors, []); console.log('SEMUA LULUS');
