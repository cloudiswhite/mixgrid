import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../src/engine.js';
import { defaultProject, sanitize, gmNote, padFromGm } from '../src/model.js';
import { PROFILES, decode, locate, profileFor, defaultRole } from '../src/devices.js';
import { mixxxMapping } from '../src/mixxx.js';

const rig = (ports = [['i', 'MPD218', 'in'], ['o', 'IAC Driver Bus 1', 'out']], project = defaultProject()) => {
  const sent = [];
  const midi = { ports: ports.map(([id, name, dir]) => ({ id, name, dir })), send: (id, b) => sent.push([id, ...b]) };
  const audio = { log: [], play(k) { this.log.push('+' + k); }, stop(k) { this.log.push('-' + k); }, stopAll() {} };
  const e = new Engine({ midi, audio, project });
  return { e, midi, audio, sent, rx: (...b) => midi.onmessage('i', b, 0) };
};

test('nada dan pad bolak-balik cocok', () => { for (let i = 0; i < 16; i++) assert.equal(padFromGm(gmNote(i)), i); });

test('pad tahan mengirim note on lalu note off di kanal bank', () => {
  const { e, sent, rx } = rig(); e.setBank(1);
  rx(0x99, 48, 100); rx(0x89, 48, 0);
  assert.deepEqual(sent, [['o', 0x91, 48, 100], ['o', 0x81, 48, 0]]);
});
test('note on dengan velocity 0 dianggap lepas', () => {
  const { e, sent, rx } = rig(); e.setBank(1); rx(0x90, 36, 90); rx(0x90, 36, 0);
  assert.deepEqual(sent.at(-1), ['o', 0x81, 36, 0]);
});
test('ganti bank saat pad ditahan tetap melepas nada yang benar', () => {
  const { e, sent, rx } = rig(); e.setBank(1);
  rx(0x90, 40, 80); e.setBank(2); rx(0x80, 40, 0);
  assert.deepEqual(sent.map((m) => m[1]), [0x91, 0x81]); assert.equal(e.down.size, 0);
});
test('mengedit nomor nada saat ditahan tetap melepas nada lama', () => {
  const { e, sent } = rig(); e.hit(1, 0, 90, 'x'); e.project.banks[1].pads[0].num = 99; e.release('x');
  assert.equal(sent.at(-1)[2], 48);
});
test('dua jari di pad yang sama: lepas hanya sekali di akhir', () => {
  const { e, sent } = rig(); e.hit(1, 0, 90, 'x'); e.hit(1, 0, 90, 'y'); e.release('x');
  assert.equal(sent.length, 1); e.release('y'); assert.equal(sent.length, 2);
});
test('mode nyala/mati', () => {
  const { e, sent } = rig(); e.project.banks[1].pads[0].mode = 'toggle';
  e.hit(1, 0, 90, 'x'); e.release('x'); assert.equal(sent.length, 1); assert.ok(e.lit('1:0'));
  e.hit(1, 0, 90, 'x'); e.release('x'); assert.equal(sent.length, 2); assert.ok(!e.lit('1:0'));
});
test('mode sekali tekan selalu menutup nada, termasuk saat ditekan cepat', async () => {
  const { e, sent } = rig(); for (let i = 0; i < 5; i++) { e.hit(0, 12, 100, 'x'); e.release('x'); }
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(sent.filter((m) => m[1] === 0x99).length, 5); assert.equal(sent.filter((m) => m[1] === 0x89).length, 5); assert.equal(e.down.size, 0);
});
test('controller dicabut saat pad ditahan: nada dilepas', () => {
  const { e, midi, sent, rx } = rig(); e.setBank(1); rx(0x90, 36, 100);
  midi.ports = midi.ports.filter((p) => p.id !== 'i'); midi.onchange();
  assert.equal(sent.at(-1)[1], 0x81); assert.equal(e.held.size, 0);
});
test('status dari aplikasi menyalakan pad tanpa mengirim balik', () => {
  const { e, sent, midi } = rig([['f', 'loopMIDI Port', 'in'], ['o', 'loopMIDI Port 1', 'out']]);
  midi.onmessage('f', [0x91, 48, 127], 0); assert.ok(e.lit('1:0')); assert.equal(sent.length, 0);
  midi.onmessage('f', [0x91, 48, 0], 0); assert.ok(!e.lit('1:0'));
});
test('stop melepas semua nada', () => {
  const { e, sent } = rig(); e.hit(1, 0, 90, 'x'); e.panic();
  assert.ok(sent.some((m) => m[1] === 0x81 && m[2] === 48)); assert.equal(sent.filter((m) => m[2] === 123).length, 16);
});
test('aftertouch mengikuti nada pad', () => {
  const { e, sent, rx } = rig(); e.setBank(1); rx(0x90, 36, 90); rx(0xa0, 36, 70);
  assert.deepEqual(sent.at(-1), ['o', 0xa1, 36, 70]);
});
test('setiap profil: 64 slot LED kembali ke slot yang sama', () => {
  for (const p of PROFILES.filter((p) => p.size === 64)) for (let s = 0; s < 64; s++) {
    const m = p.led(s, [255, 0, 0], true, false);
    const note = m[0] !== 0xf0 ? m[1] : p.id === 'apc-mini2' ? m[7] : p.id === 'lp-2' ? m[7] : m[8];
    assert.equal(decode(p, null, [0x90, note, 100]).slot, s, p.id);
    if (m[0] === 0xf0) { assert.equal(m.at(-1), 0xf7); assert.ok(m.slice(1, -1).every((b) => b >= 0 && b < 128)); }
  }
});
test('nama perangkat dikenali', () => {
  const t = { 'LPMiniMK3 MIDI': 'lp-mini3', 'MIDIIN2 (LPX MIDI)': 'lp-x', 'Launchpad MK2': 'lp-2', 'Launchpad S': 'lp-1', 'Launchpad Mini': 'lp-1', 'Launchpad Pro': 'gm', 'APC mini mk2 Control': 'apc-mini2', 'APC MINI': 'apc-mini', 'DDJ-FLX4': 'ddj', 'MPD218': 'gm', 'Numark MixDeck': 'gm' };
  for (const [n, id] of Object.entries(t)) assert.equal(profileFor(n).id, id, n);
});
test('DDJ: deck 1 dan deck 2 masuk ke separuh atas dan bawah', () => {
  const p = profileFor('DDJ-400');
  assert.equal(decode(p, null, [0x97, 3, 127]).slot, 3); assert.equal(decode(p, null, [0x99, 0, 127]).slot, 8); assert.equal(decode(p, null, [0x90, 11, 127]), null);
});
test('hasil Ajari pad mengalahkan profil, termasuk pad CC dan tombol bank', () => {
  const learn = { '176:20': 5, '144:99': 66 }, p = profileFor('apa saja');
  assert.equal(decode(p, learn, [0xb0, 20, 127]).slot, 5); assert.equal(decode(p, learn, [0xb0, 20, 0]).on, false);
  assert.equal(decode(p, learn, [0x90, 99, 1]).nav, 2); assert.equal(decode(p, learn, [0x90, 36, 100]), null);
});
test('kuadran 8x8', () => {
  assert.deepEqual(locate(0, 64, 0), [0, 0]); assert.deepEqual(locate(7, 64, 0), [1, 3]); assert.deepEqual(locate(63, 64, 5), [7, 15]);
});
test('fungsi port bawaan', () => {
  const ins = [{ name: 'LPX MIDI In' }];
  assert.equal(defaultRole({ dir: 'out', name: 'LPX MIDI Out' }, ins), 'led');
  assert.equal(defaultRole({ dir: 'out', name: 'MIDIOUT2 (LPX MIDI)' }, [{ name: 'MIDIIN2 (LPX MIDI)' }]), 'led');
  assert.equal(defaultRole({ dir: 'out', name: 'Synth' }, ins), 'off'); assert.equal(defaultRole({ dir: 'in', name: 'LPX DAW' }, ins), 'off');
});
test('set rusak tidak merusak aplikasi', () => {
  for (const bad of [null, 1, [], {}, { banks: [null, 3] }, { banks: [{ pads: [{ num: 'x', ch: 99, color: 'url(x)', sound: '<img>' }] }] }]) {
    const p = sanitize(bad); assert.equal(p.banks.length, 8); for (const b of p.banks) for (const d of b.pads) { assert.ok(d.num >= 0 && d.num < 128); assert.ok(!d.color || /^(#|[abc]$)/.test(d.color)); }
  }
  assert.deepEqual(sanitize(JSON.parse(JSON.stringify(defaultProject()))), defaultProject());
});
test('mapping Mixxx: tidak ada input ganda dan nilainya cocok dengan pesan mesin', () => {
  const p = defaultProject(), xml = mixxxMapping(p), { e, sent } = rig(undefined, p);
  const ctl = [...xml.matchAll(/<control>.*?<group>(.*?)<\/group><key>(.*?)<\/key><status>(.*?)<\/status><midino>(.*?)<\/midino>/g)].map((m) => [m[1], m[2], +m[3], +m[4]]);
  assert.equal(new Set(ctl.map((c) => c[2] + ':' + c[3])).size, ctl.length); assert.equal(ctl.length, (16 * 3 + 16 * 2) * 2);
  p.banks.forEach((b, bi) => b.pads.forEach((d, pi) => { if (!d.mx) return; sent.length = 0; e.hit(bi, pi, 100, 'x'); e.release('x');
    for (const [, st, n] of sent) assert.ok(ctl.some((c) => c[0] === d.mx[0] && c[1] === d.mx[1] && c[2] === st && c[3] === n), d.name); }));
});
test('Mixdeck: tekan dan lepas dikirim berpasangan, status menyalakan pad', async () => {
  const { e } = rig(); const log = []; e.deck = { act: (id, on) => log.push([id, on]) };
  e.hit(1, 0, 90, 'x'); e.project.banks[1].pads[0].md = 'lain'; e.release('x');
  assert.deepEqual(log, [['hot1A', true], ['hot1A', false]]);
  e.reindex(); e.deckState(['playB', 'hot2A']); assert.ok(e.lit('4:8') && e.lit('1:1')); e.deckState([]); assert.ok(!e.lit('4:8'));
});
test('set versi 1 mendapat fungsi Mixdeck', () => {
  const old = JSON.parse(JSON.stringify(defaultProject())); old.v = 1; for (const b of old.banks) for (const p of b.pads) delete p.md;
  const p = sanitize(old); assert.equal(p.banks[1].pads[0].md, 'hot1A'); assert.equal(p.banks[4].pads[12].md, 'killLoB');
});
