import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SOUNDS, LOOPS, CATS, render, zoneOf } from '../src/sounds.js';
import { TEMPLATES, template, padFor } from '../src/templates.js';
import { sanitize, defaultProject, CHORDS, chordName } from '../src/model.js';
import { Clock } from '../src/clock.js';
import { pitchOf } from '../src/audio.js';
import { Engine } from '../src/engine.js';

const rig = (project = template('house')) => {
  let t = 0; const log = [];
  const audio = { now: () => t, note: (sound, d, o) => { const v = { sound, ...o }; log.push(v); return v; }, end: (v, at) => { v.ended = at; }, click: (at, f) => log.push({ click: at, f }), beat() {}, play(k, d, vel, at) { log.push({ k, t: at }); }, stop() {}, cancel() {}, stopAll() {} };
  const pulses = [], clock = new Clock({ audio, project, on: { pulse: (k, v, at) => pulses.push([k, v, at]) } });
  return { clock, log, pulses, project, audio, run(sec) { const end = t + sec; while (t < end) { t += 0.025; clock.tick(); } }, get t() { return t; }, set t(v) { t = v; } };
};

test('semua suara bersih: tidak ada NaN, tidak pecah, dan berakhir hening', () => {
  for (const id in SOUNDS) if (!SOUNDS[id].rec) for (const c of render(id)) {
    let pk = 0, sum = 0; for (const v of c) { assert.ok(Number.isFinite(v), id); pk = Math.max(pk, Math.abs(v)); sum += v; }
    assert.ok(pk > 0.15 && pk <= 0.9, `${id} ${pk}`); assert.ok(Math.abs(sum / c.length) < 0.02, `${id} DC`); if (!SOUNDS[id].loop) { assert.ok(Math.abs(c.at(-1)) < 1e-3 && Math.abs(c[0]) < 0.5, id); continue; }
    // Pad panjang: lompatan di titik sambung tidak lebih besar daripada langkah biasa di dalamnya, dan volumenya rata.
    let step = 0; for (let i = 1; i < c.length; i++) step = Math.max(step, Math.abs(c[i] - c[i - 1])); assert.ok(Math.abs(c[0] - c.at(-1)) <= step, id + ' sambungan');
  }
});
test('loop memakai suara yang ada dan panjangnya kelipatan satu bar', () => {
  for (const [id, l] of Object.entries(LOOPS)) { assert.ok(CATS.includes(l.cat), id); for (const t of l.tracks) { assert.ok(SOUNDS[t.sound], id); assert.equal(t.steps.length % 16, 0, id); assert.equal(l.steps % t.steps.length, 0, id); } }
});
test('setiap template utuh setelah disimpan dan dimuat lagi', () => {
  for (const { id } of TEMPLATES) { const p = template(id); assert.deepEqual(sanitize(JSON.parse(JSON.stringify(p))), p, id); for (const b of p.banks) for (const d of b.pads) assert.ok(!d.sound || SOUNDS[d.sound] || LOOPS[d.sound], id); }
  assert.ok(template('house').banks.slice(4).every((b) => b.pads.every((d) => d.md)), 'bank E sampai H untuk Mixdeck');
});
test('mengganti template tidak mengubah tema dan controller', () => {
  const p = template('house'); p.theme = 'ember'; p.learn = { X: { '144:1': 2 } }; const q = template('koplo', p);
  assert.equal(q.theme, 'ember'); assert.deepEqual(q.learn, p.learn); assert.equal(q.bpm, 145);
});
test('set lama versi 2 tetap terbaca', () => {
  const old = JSON.parse(JSON.stringify(defaultProject())); old.v = 2; for (const k of ['bpm', 'key', 'launch', 'follow', 'offset', 'seq']) delete old[k]; for (const b of old.banks) for (const d of b.pads) for (const k of ['pan', 'filter', 'echo', 'verb', 'attack', 'release', 'chord']) delete d[k];
  assert.deepEqual(sanitize(old), defaultProject());
});
test('pola berjalan tepat di kisi 1/16', () => {
  const r = rig(); r.project.seq = { bars: 1, swing: 0, tracks: { '0:0': Array.from({ length: 64 }, (_, i) => (i % 4 ? 0 : 100)) } };
  r.clock.setBpm(120); r.clock.play(); r.run(4); const at = r.pulses.map((p) => p[2]);
  assert.ok(at.length >= 8); at.forEach((t, i) => assert.ok(Math.abs(t - at[0] - i * 0.5) < 1e-6));
});
test('mengganti tempo di tengah jalan tidak melompat', () => {
  const r = rig(); r.project.seq = { bars: 1, swing: 0, tracks: { '0:0': Array(64).fill(100) } }; r.clock.setBpm(120); r.clock.play(); r.run(1); const n = r.pulses.length; r.clock.setBpm(140); r.run(1);
  const d = r.pulses.slice(n + 1).map((p, i) => p[2] - r.pulses[n + i][2]); d.forEach((x) => assert.ok(Math.abs(x - 15 / 140) < 1e-6));
});
test('loop kedua menunggu awal bar, loop di grup sama berhenti di saat yang sama', () => {
  const r = rig(); const midi = { ports: [], send() {} }, e = new Engine({ midi, audio: r.audio, project: r.project, clock: r.clock });
  r.clock.setBpm(120); e.hit(1, 0, 110, 'a'); e.release('a'); r.run(0.7); e.hit(1, 1, 110, 'b'); e.release('b'); assert.ok(!e.toggled.has('1:0') && e.toggled.has('1:1')); r.run(2.2);
  const t0 = r.log[0].t, claps = r.log.filter((v) => v.sound === 'clap-lebar').map((v) => +(v.t - t0).toFixed(3)); assert.ok(claps.every((t) => t < 2)); // loop pertama punya clap, hanya di bar pertama
  const kicks = r.log.filter((v) => v.sound === 'kick-house').map((v) => +(v.t - t0).toFixed(3)); assert.deepEqual(kicks.slice(0, 5), [0, 0.5, 1, 1.5, 2]);
  e.panic(); assert.equal(r.clock.loops.size, 0); assert.ok(!r.clock.running);
});
test('jam mengikuti Mixdeck dan fase bar ikut benar', () => {
  const r = rig(); r.clock.play(); r.run(0.5);
  for (let i = 0; i < 40; i++) { r.run(0.2); r.clock.sync(128, 17.3 + r.t * 128 / 60 + (i % 2 ? 0.01 : -0.01)); }
  const e = ((17.3 + r.t * 128 / 60 - r.clock.beat()) % 4 + 6) % 4 - 2; assert.ok(Math.abs(e) < 0.02, String(e)); assert.equal(r.clock.bpm, 128); assert.ok(r.clock.following);
});
test('merekam menaruh pukulan di langkah terdekat', () => {
  const r = rig(); r.project.seq = { bars: 1, swing: 0, tracks: {} }; r.clock.setBpm(120); r.clock.play(); r.clock.rec = true; r.run(0.5);
  r.clock.record('0:3', 90, r.clock.time(1.02)); assert.equal(r.project.seq.tracks['0:3'][4], 90);
});
test('note repeat berhenti saat pad dilepas', () => {
  const r = rig(), e = new Engine({ midi: { ports: [], send() {} }, audio: r.audio, project: r.project, clock: r.clock }); r.clock.repeat = 1; r.clock.setBpm(120);
  e.hit(0, 12, 100, 'x'); r.run(1); e.release('x'); const n = r.log.length; assert.ok(n >= 8 && n <= 10, String(n)); r.run(1); assert.equal(r.log.length, n); assert.ok(!r.clock.running);
});
test('suara bawaan dipasang dengan mode yang cocok', () => { assert.equal(padFor('p:house-drum').mode, 'toggle'); assert.equal(padFor('bass-808').mode, 'hold'); assert.equal(padFor('kick').mode, 'trigger'); });
test('template Gereja: 12 nada dasar, dan berpindah nada mematikan nada sebelumnya', () => {
  const p = template('gereja'), log = [], audio = { now: () => 0, play: (k) => log.push('+' + k), stop: (k) => log.push('-' + k), cancel() {}, stopAll() {} };
  for (const b of p.banks.slice(0, 4)) { assert.deepEqual(b.pads.slice(0, 12).map((d) => ((d.pitch % 12) + 12) % 12), [...Array(12).keys()]); for (const d of b.pads.slice(0, 12)) assert.ok(d.mode === 'toggle' && d.choke === 6 && d.release > 1); }
  const e = new Engine({ midi: { ports: [], send() {} }, audio, project: p });
  e.hit(0, 0, 100, 'a'); e.release('a'); e.hit(0, 7, 100, 'a'); e.release('a'); e.hit(1, 2, 100, 'a'); e.release('a');
  assert.deepEqual([...e.toggled], ['1:2']); assert.deepEqual(log.filter((x) => x[0] === '+'), ['+0:0', '+0:7', '+1:2']);
  p.banks[0].pads[0].mode = 'trigger'; assert.equal(sanitize(JSON.parse(JSON.stringify(p))).banks[0].pads[0].mode, 'toggle');
});
test('template Keyboard Pro: akor diatonis, nama mengikuti nada dasar', () => {
  const p = template('keyboard'), in_ = new Set([0, 2, 4, 5, 7, 9, 11]);
  for (const b of p.banks.slice(0, 4)) for (const d of b.pads) { assert.ok(CHORDS[d.chord].length > 1); assert.equal(d.name, chordName(d)); if (!['A#', 'E'].includes(d.name)) for (const n of CHORDS[d.chord]) assert.ok(in_.has((((d.pitch + n) % 12) + 12) % 12), d.name); }
  assert.deepEqual(p.banks[0].pads.slice(0, 4).map((d) => d.name), ['C', 'G', 'Am', 'F']); assert.equal(chordName(p.banks[0].pads[2], 2), 'Bm');
});
test('nada rekaman keyboard terbaca, termasuk nada dengan banyak harmonik', () => {
  for (const f of [65.4, 130.8, 185, 261.6, 523.3]) { const x = Float32Array.from({ length: 44100 }, (_, i) => { let s = 0; for (let h = 1; h < 9; h++) s += Math.sin(i * h * f * 2 * Math.PI / 44100 + h) / h; return s * 0.2; }); assert.ok(Math.abs(1200 * Math.log2(pitchOf(x, 1000, 44100) / f)) < 6, `${f} ${pitchOf(x, 1000, 44100)}`); }
});

test('rekaman: isi berkas lengkap, nada terdekat dipilih, lapisan mengikuti kerasnya pukulan, dan bergiliran', () => {
  const pack = JSON.parse(fs.readFileSync(new URL('../samples/pack.json', import.meta.url), 'utf8'));
  for (const [id, s] of Object.entries(SOUNDS)) if (s.rec) { assert.equal(pack[id]?.length, s.zones.length, id); assert.ok(CATS.includes(s.cat), id); assert.equal(s.zones.some((z) => !z[1]), true, id + ' butuh lapisan paling pelan'); }
  const p = SOUNDS['r-piano']; for (const semi of [-24, -7, 0, 3, 12, 30]) { const z = zoneOf(p, semi, 100); assert.ok(Math.abs(p.zones[z.i][0] + z.semi - (57 + semi)) < 1e-6); assert.ok(semi < -12 || semi > 15 || Math.abs(z.semi) <= 6.2, `${semi} ${z.semi}`); }
  const k = SOUNDS['r-kick']; assert.equal(zoneOf(k, 0, 20).i, 0); assert.equal(zoneOf(k, 0, 80).i, 1); assert.notEqual(zoneOf(k, 0, 127, 0).i, zoneOf(k, 0, 127, 1).i);
});
test('loop bisa memainkan akor dan pukulan pelan memakai lapisan pelan', () => {
  const r = rig(); r.clock.launch('a', { sound: 'p:house-grand', pitch: 2 }, 127); r.run(1);
  assert.deepEqual(r.log[0].notes, [0, 3, 7]); assert.equal(r.log[0].semi, 2); assert.equal(r.log[0].hard, 127);
});
