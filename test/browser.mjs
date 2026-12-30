// Uji di Chrome sungguhan dengan perangkat MIDI tiruan, termasuk mode nirkabel lewat server asli.
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { template } from '../src/templates.js';
import { createRequire } from 'node:module';
const { startRemote } = createRequire(import.meta.url)('../electron/remote-server.js');
const shots = process.argv[2] || '/tmp/shots'; fs.mkdirSync(shots, { recursive: true });
const br = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
// Lewat http seperti versi web. Di file:// Chrome kadang memulai penyimpanan kosong setelah halaman dimuat ulang.
const page = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(fs.readFileSync('dist/index.html')); }).listen(8455, '127.0.0.1');
const mock = () => {
  const mk = (id, name, type) => ({ id, name, type, state: 'connected', send(b) { window.__out.push([name, performance.now(), ...b]); } });
  window.__out = [];
  const I = [mk('1', 'MPD218', 'input'), mk('2', 'LPX MIDI Out', 'input'), mk('3', 'loopMIDI Port', 'input')], O = [mk('4', 'LPX MIDI In', 'output'), mk('5', 'loopMIDI Port 1', 'output')];
  window.__rx = (n, ...b) => I.find((p) => p.name === n).onmidimessage({ data: Uint8Array.from(b), timeStamp: performance.now() });
  navigator.requestMIDIAccess = async () => ({ inputs: new Map(I.map((p) => [p.id, p])), outputs: new Map(O.map((p) => [p.id, p])) });
};
const errors = [], SET = JSON.stringify(template('mixdeck'));
const open = async (w, h, url = 'http://localhost:8455/', touch = true, pre = mock, fresh = false) => {
  const p = await (await br.createBrowserContext()).newPage();
  p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.setViewport({ width: w, height: h, deviceScaleFactor: 2, hasTouch: touch, isMobile: touch });
  if (pre) { await p.evaluateOnNewDocument(pre); if (!fresh) await p.evaluateOnNewDocument((s) => { localStorage.mixgrid ||= s; }, SET); }
  await p.goto(url); await new Promise((r) => setTimeout(r, 300)); return p;
};
const fits = async (p, tag) => { const r = await p.evaluate(() => {
  const bad = []; if (document.documentElement.scrollWidth > innerWidth) bad.push('lebar');
  for (const s of ['#nav button', '#banks button', '#bar button', '.pad', '#stop', '#chip', '#panel button:not([data-cat])', '#panel input', '#panel select']) for (const e of document.querySelectorAll(s)) { const b = e.getBoundingClientRect(); if (b.width && (b.right > innerWidth + 1 || b.left < -1)) bad.push(s); }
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
assert.equal(await p.$eval('#grid', (e) => e.querySelectorAll('img').length), 0); await p.click('[data-do="undo"]'); assert.equal(await p.$eval('#eName', (e) => e.value), 'Cue B5');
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

// ---------- Pustaka, template, dan pola ----------
{
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (const [w, h, t] of [[390, 844, 'phone'], [360, 640, 'kecil'], [844, 390, 'landscape'], [820, 1180, 'tablet'], [1180, 820, 'tablet-lebar']]) {
    const q = await open(w, h, undefined, true, mock, true);
    await q.evaluateOnNewDocument(() => {}); await fits(q, t + ' awal'); await q.screenshot({ path: `${shots}/${t}-house.png` });
    await q.click('nav [data-mode="lib"]'); await fits(q, t + ' template'); await q.screenshot({ path: `${shots}/${t}-template.png` });
    await q.click('[data-seg="lib"] [data-v="snd"]'); await fits(q, t + ' pustaka'); await q.screenshot({ path: `${shots}/${t}-pustaka.png` });
    await q.click('nav [data-mode="seq"]'); await fits(q, t + ' pola'); await q.screenshot({ path: `${shots}/${t}-pola.png` });
    if (t === 'phone') {
      await q.click('nav [data-mode="lib"]'); await q.click('[data-seg="lib"] [data-v="tpl"]'); await q.click('[data-tpl="koplo"]'); assert.equal(await q.$eval('[data-k="0:0"] b', (e) => e.textContent), 'Horn'); assert.match(await q.$eval('#tempo', (e) => e.textContent), /145/);
      // Cari, dengarkan, lalu pasang ke pad.
      await q.click('[data-seg="lib"] [data-v="snd"]'); await q.click('[data-k="0:5"]'); await q.type('#find', 'acid'); assert.deepEqual(await q.$$eval('[data-use]', (e) => e.map((x) => x.dataset.use)), ['bass-acid', 'p:techno-acid']);
      await q.click('[data-hear="p:techno-acid"]'); await wait(200); await q.click('[data-use="p:techno-acid"]'); assert.equal(await q.$eval('[data-k="0:5"] b', (e) => e.textContent), 'Techno acid');
      await q.evaluate(() => window.__out.length = 0);
      // Pola diputar: pad menyala dan mengirim MIDI; keluaran audio direkam dan tidak hening.
      await q.click('nav [data-mode="seq"]'); await q.click('[data-do="wav"]'); await q.waitForFunction(() => /Selesai/.test(document.querySelector('[data-do="wav"]').textContent), { timeout: 5000 });
      await q.evaluate(() => { window.__save = null; const c = URL.createObjectURL; URL.createObjectURL = (b) => { window.__save = b; return c(b); }; });
      await q.evaluate(() => document.querySelector('[data-t="play"]').click()); await wait(900); await q.screenshot({ path: `${shots}/phone-pola-main.png` }); await wait(900);
      assert.ok(await q.evaluate(() => window.__out.filter((m) => m[0].startsWith('loop') && m[2] === 0x99).length) >= 6, 'pola mengirim MIDI');
      await q.click('[data-do="wav"]'); await q.waitForFunction(() => window.__save?.size > 1000, { timeout: 5000 });
      const w1 = await q.evaluate(async () => { const v = new DataView(await window.__save.arrayBuffer()), sr = v.getUint32(24, true); let pk = 0, sq = 0, n = 0; for (let o = 44; o + 2 < v.byteLength; o += 3) { const s = (v.getUint8(o) | (v.getUint8(o + 1) << 8) | (v.getInt8(o + 2) << 16)) / 8388608; pk = Math.max(pk, Math.abs(s)); sq += s * s; n++; } return { sr, sec: n / 2 / sr, pk, rms: Math.sqrt(sq / n) }; });
      console.log('rekaman', w1); assert.ok(w1.sec > 1.5 && w1.rms > 0.01 && w1.pk <= 1);
      // Mengedit langkah, dan rekam langsung.
      await q.click('[data-k="0:0"]'); await q.click('[data-step="3"]'); assert.match(await q.$eval('[data-step="3"]', (e) => e.className), /l2/);
      await q.evaluate(() => document.querySelector('[data-t="rec"]').click()); await q.click('[data-k="0:3"]'); await wait(200); assert.equal(await q.evaluate(() => window.__mg.engine.project.seq.tracks['0:3']?.filter(Boolean).length), 1, 'pukulan terekam');
      await q.click('#stop'); await wait(200); assert.equal(await q.$eval('[data-t="play"]', (e) => e.getAttribute('aria-pressed')), 'false');
      // Simpan set, ganti template, muat lagi setelah halaman dibuka ulang.
      await q.click('nav [data-mode="lib"]'); await q.click('[data-seg="lib"] [data-v="sets"]'); await q.click('[data-do="set-save"]'); await q.click('[data-seg="lib"] [data-v="tpl"]'); await q.click('[data-tpl="lofi"]'); await wait(400); await q.reload(); await wait(300);
      assert.match(await q.$eval('#tempo', (e) => e.textContent), /82/); await q.click('nav [data-mode="lib"]'); await q.click('[data-seg="lib"] [data-v="sets"]'); await q.click('.btn[data-setload="0"]'); assert.equal(await q.$eval('[data-k="0:5"] b', (e) => e.textContent), 'Techno acid');
    }
    await q.close();
  }
}

// ---------- Template Gereja: pad panjang dan perpindahan nada ----------
for (const [w, h, t] of [[390, 844, 'phone'], [820, 1180, 'tablet'], [1180, 820, 'tablet-lebar']]) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), q = await open(w, h, undefined, true, mock, true);
  await q.click('nav [data-mode="lib"]'); await q.click('[data-tpl="gereja"]'); await fits(q, t + ' gereja');
  if (t === 'phone') {
    await q.click('[data-seg="lib"] [data-v="snd"]'); await q.evaluate(() => document.querySelector('[data-cat="Ibadah"]').click()); await q.screenshot({ path: `${shots}/phone-ibadah.png` });
    await q.evaluate(() => document.querySelector('[data-hear="ibadah-string"]').click()); assert.equal(await q.$eval('[data-hear="ibadah-string"]', (e) => e.getAttribute('aria-pressed')), 'true'); await q.evaluate(() => document.querySelector('[data-hear="ibadah-string"]').click());
    await q.click('nav [data-mode="edit"]'); await q.click('[data-k="0:0"]'); await q.$eval('#eAttack', (e) => e.scrollIntoView()); await q.screenshot({ path: `${shots}/phone-gereja-edit.png` }); await q.click('#stop');
  }
  await q.click('nav [data-mode="main"]'); await q.click('[data-k="0:0"]'); await wait(200);
  if (t === 'tablet') {
    // C selama 7,5 detik (melewati titik sambung), pindah ke G, lalu Stop. Tidak boleh ada lubang di tengah.
    await wait(1800); await q.evaluate(async () => { window.__r = await window.__mg.audio.record(); }); await wait(5500); await q.click('[data-k="0:7"]'); await wait(3500);
    assert.equal(await q.$$eval('.pad.lit', (e) => e.length), 1);
    await q.click('#stop'); await wait(900); assert.equal(await q.evaluate(() => window.__mg.audio.live.size), 0);
    const db = await q.evaluate(async () => { const b = await window.__r.stop(), v = new DataView(b.buffer), sr = v.getUint32(24, true), W = Math.floor(sr * 0.25), out = []; for (let o = 44; o + W * 6 <= v.byteLength; o += W * 6) { let s = 0; for (let i = 0; i < W * 2; i++) s += (((v.getUint8(o + i * 3 + 1)) | (v.getInt8(o + i * 3 + 2) << 8)) / 32768) ** 2; out.push(+(10 * Math.log10(s / W / 2 + 1e-9)).toFixed(1)); } return out; });
    console.log('pad ibadah dB', db.join(' ')); assert.ok(Math.min(...db.slice(1, 34)) > Math.max(...db) - 12, 'tidak ada lubang');
  }
  await q.screenshot({ path: `${shots}/${t}-gereja.png` });
  // Rekaman asli: berbunyi begitu template dimuat, dengan lapisan pukulan, dan tersaring di pustaka.
  await q.click('#stop'); await q.click('nav [data-mode="lib"]'); await q.evaluate(() => document.querySelector('[data-seg="lib"] [data-v="tpl"]').click()); await q.click('[data-tpl="worship"]'); await q.click('nav [data-mode="main"]');
  await q.click('[data-k="0:12"]'); await q.waitForFunction(() => window.__mg.audio.buffers.get('r-kick')?.length === 4 && window.__mg.audio.buffers.get('r-piano')?.length === 7, { timeout: 8000 });
  await q.click('[data-k="0:12"]'); assert.ok(await q.evaluate(() => window.__mg.audio.live.size > 0), 'kick asli berbunyi');
  await q.click('[data-bank="1"]'); await q.click('[data-k="1:0"]'); await q.click('[data-k="1:8"]'); await wait(2500); assert.ok(await q.evaluate(() => window.__mg.audio.live.size > 1), 'loop band berjalan');
  await fits(q, t + ' worship'); await q.screenshot({ path: `${shots}/${t}-worship.png` }); await q.click('#stop'); await q.click('[data-bank="0"]');
  await q.click('nav [data-mode="lib"]'); await q.click('[data-seg="lib"] [data-v="snd"]'); await q.click('[data-cat="Rekaman asli"]'); assert.equal(await q.$$eval('.snd', (e) => e.length), 67);
  await q.click('[data-hear="r-harpa"]'); await wait(300); assert.ok(await q.evaluate(() => window.__mg.audio.live.size > 0), 'contoh harpa'); await fits(q, t + ' rekaman'); await q.screenshot({ path: `${shots}/${t}-rekaman.png` });
  if (t !== 'tablet') {
    // Keyboard Pro: akor langsung setelah template dimuat, saat suaranya mungkin belum selesai dibuat.
    await q.click('#stop'); await q.evaluate(() => { for (const k of ['pro-analog']) window.__mg.audio.buffers.delete(k); });
    await q.click('nav [data-mode="lib"]'); await q.evaluate(() => document.querySelector('[data-seg="lib"] [data-v="tpl"]').click()); await q.click('[data-tpl="keyboard"]'); await fits(q, t + ' keyboard'); await q.click('nav [data-mode="main"]');
    await q.evaluate(() => window.__mg.audio.record().then((r) => { window.__r = r; })); await wait(200);
    await q.click('[data-k="0:0"]'); await wait(2500); await q.click('[data-k="0:2"]'); await wait(2500);
    assert.equal(await q.evaluate(() => window.__mg.audio.voices.size), 1); assert.equal(await q.$eval('[data-k="0:2"] b', (e) => e.textContent), 'Am');
    const r = await q.evaluate(async () => { const b = await window.__r.stop(), v = new DataView(b.buffer); let pk = 0, sq = 0, n = 0; for (let o = 44; o + 2 < v.byteLength; o += 3) { const s = (v.getUint8(o + 1) | (v.getInt8(o + 2) << 8)) / 32768; pk = Math.max(pk, Math.abs(s)); sq += s * s; n++; } return { pk, rms: Math.sqrt(sq / n) }; });
    console.log('akor', t, r); assert.ok(r.rms > 0.02 && r.pk < 0.9);
    await q.click('nav [data-mode="seq"]'); await q.select('#key', '2'); assert.equal(await q.$eval('[data-k="0:0"] b', (e) => e.textContent), 'D'); await q.click('nav [data-mode="main"]');
    await wait(2700); await q.screenshot({ path: `${shots}/${t}-keyboard.png` });
    await q.click('nav [data-mode="edit"]'); await fits(q, t + ' edit akor'); await q.screenshot({ path: `${shots}/${t}-keyboard-edit.png` });
  } await q.close();
}

// ---------- Gaya keyboard dan pad dari rekaman sendiri ----------
{
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), q = await open(390, 844, undefined, true, mock, true);
  // Rekaman tiruan: nada C# yang ditahan 7 detik, dengan awalan keras, ekor memudar, dan hening di depan.
  const sr = 44100, n = sr * 9, w = Buffer.alloc(44 + n * 2); w.write('RIFF', 0); w.writeUInt32LE(36 + n * 2, 4); w.write('WAVEfmt ', 8); w.writeUInt32LE(16, 16); w.writeUInt16LE(1, 20); w.writeUInt16LE(1, 22); w.writeUInt32LE(sr, 24); w.writeUInt32LE(sr * 2, 28); w.writeUInt16LE(2, 32); w.writeUInt16LE(16, 34); w.write('data', 36); w.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) { const t = i / sr - 0.7, e = t < 0 ? 0 : t < 7 ? 0.5 + 0.4 * Math.exp(-t * 8) : 0.5 * Math.exp(-(t - 7) * 5); let s = 0; for (let h = 1; h < 7; h++) s += Math.sin(2 * Math.PI * 277.18 * h * t + h) / h; w.writeInt16LE(Math.round(s * e * 9000), 44 + i * 2); }
  fs.writeFileSync('/tmp/Pad Saya.wav', w);
  await q.click('nav [data-mode="lib"]'); await q.click('[data-tpl="gaya"]'); assert.equal(await q.$eval('[data-bank="0"] span', (e) => e.textContent), 'Gaya Roland');
  await q.click('[data-seg="lib"] [data-v="snd"]'); await q.evaluate(() => document.querySelector('[data-cat="Gaya Korg"]').click()); await fits(q, 'gaya'); await q.screenshot({ path: `${shots}/phone-gaya.png` });
  // Satu bank diganti sekaligus, akornya tetap.
  await q.evaluate(() => document.querySelector('[data-use="pro-k-gelombang"]').click()); assert.ok(await q.evaluate(() => window.__mg.engine.project.banks[0].pads.every((d) => d.sound === 'pro-k-gelombang') && window.__mg.engine.project.banks[0].pads[2].chord === 'min'));
  const [fc] = await Promise.all([q.waitForFileChooser(), q.evaluate(() => document.querySelector('[data-do="kbd"]').click())]); await fc.accept(['/tmp/Pad Saya.wav']);
  await q.waitForSelector('[data-use^="v:"]', { timeout: 8000 }); await q.screenshot({ path: `${shots}/phone-rekaman.png` });
  const loop = await q.evaluate(() => { const id = document.querySelector('[data-use^="v:"]').dataset.use, b = window.__mg.audio.buffers.get(id), x = b.getChannelData(0); let step = 0, z = 0; for (let i = 1; i < x.length; i++) { step = Math.max(step, Math.abs(x[i] - x[i - 1])); if (x[i - 1] < 0 && x[i] >= 0) z++; } const pow = (f) => { let a = 0, c = 0; for (let i = 0; i < 88200; i++) { a += x[i] * Math.cos(2 * Math.PI * f * i / b.sampleRate); c += x[i] * Math.sin(2 * Math.PI * f * i / b.sampleRate); } return Math.hypot(a, c); }; return { detik: b.duration, sambungan: Math.abs(x[0] - x.at(-1)), langkah: step, C: pow(261.63) / 88200, Cis: pow(277.18) / 88200 }; });
  console.log('pad rekaman', loop); assert.ok(loop.detik > 2 && loop.sambungan <= loop.langkah && loop.C > loop.Cis * 10);
  await q.click('[data-use^="v:"]'); assert.equal(await q.$eval('[data-k="0:2"] b', (e) => e.textContent), 'Am');
  await q.click('nav [data-mode="main"]'); await q.click('[data-k="0:2"]'); await wait(800); assert.equal(await q.evaluate(() => window.__mg.audio.voices.size), 1); await q.click('#stop');
  await wait(400); await q.reload(); await wait(700); await q.click('[data-k="0:0"]'); await wait(800); assert.equal(await q.evaluate(() => window.__mg.audio.voices.size), 1, 'pad rekaman tetap ada setelah dibuka ulang'); await q.close();
}

// Mode nirkabel: halaman komputer + server asli + phone.
let hostPage, srv;
srv = await startRemote({ html: () => fs.readFileSync('dist/index.html'), host: '127.0.0.1', port: 0, onEvent: (...a) => hostPage?.evaluate((x) => window.__remote(...x), a) });
hostPage = await (await br.createBrowserContext()).newPage(); hostPage.on('pageerror', (e) => errors.push(e.message));
await hostPage.exposeFunction('__send', (id, t) => srv.send(id, t)); await hostPage.evaluateOnNewDocument(mock); await hostPage.evaluateOnNewDocument((s) => { localStorage.mixgrid ||= s; }, SET);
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
srv.stop(); page.close(); await br.close(); assert.deepEqual(errors, []); console.log('SEMUA LULUS');
