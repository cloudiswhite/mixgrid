// Profil perangkat. Setiap profil mengubah pesan MIDI mentah menjadi posisi pad.
// Slot 0..63 dihitung dari kiri atas; size 16 selalu mengikuti bank aktif.
import { padFromGm } from './model.js';

const SYX = (...b) => [0xf0, ...b, 0xf7];
const novation = (id) => ({
  size: 64,
  init: () => [SYX(0, 0x20, 0x29, 2, id, 0x0e, 1)],
  exit: () => [SYX(0, 0x20, 0x29, 2, id, 0x0e, 0)],
  slot: grid10, nav: (st, n) => (st === 0xb0 && n >= 91 && n <= 98 ? n - 91 : -1),
  led: (slot, [r, g, b]) => SYX(0, 0x20, 0x29, 2, id, 3, 3, note10(slot), r >> 1, g >> 1, b >> 1),
});
function grid10(st, n) {
  const row = Math.floor(n / 10), col = n % 10;
  return st !== 0x90 || row < 1 || row > 8 || col < 1 || col > 8 ? -1 : (8 - row) * 8 + col - 1;
}
const note10 = (slot) => (8 - (slot >> 3)) * 10 + (slot & 7) + 1;
const apcSlot = (st, n) => (st !== 0x90 || n > 63 ? -1 : (7 - (n >> 3)) * 8 + (n & 7));
const apcNote = (slot) => (7 - (slot >> 3)) * 8 + (slot & 7);
const bi = (v) => [v >> 7, v & 127];

export const PROFILES = [
  { id: 'lp-mini3', name: 'Launchpad Mini MK3', re: /LPMiniMK3|Launchpad Mini MK3/i, ...novation(0x0d) },
  { id: 'lp-x', name: 'Launchpad X', re: /\bLPX\b|Launchpad X/i, ...novation(0x0c) },
  { id: 'lp-pro3', name: 'Launchpad Pro MK3', re: /LPProMK3|Launchpad Pro MK3/i, ...novation(0x0e) },
  {
    id: 'lp-2', name: 'Launchpad MK2', re: /Launchpad MK2/i, size: 64, slot: grid10,
    init: () => [SYX(0, 0x20, 0x29, 2, 0x18, 0x22, 0)], exit: () => [SYX(0, 0x20, 0x29, 2, 0x18, 0x0e, 0)],
    nav: (st, n) => (st === 0xb0 && n >= 104 && n <= 111 ? n - 104 : -1),
    led: (slot, c) => SYX(0, 0x20, 0x29, 2, 0x18, 0x0b, note10(slot), ...c.map((v) => v >> 2)),
  },
  {
    id: 'lp-1', name: 'Launchpad / S / Mini', re: /Launchpad( S| Mini)?(?! (MK|X|Pro))/i, size: 64,
    init: () => [[0xb0, 0, 0]], exit: () => [[0xb0, 0, 0]],
    slot: (st, n) => (st !== 0x90 || (n & 15) > 7 ? -1 : (n >> 4) * 8 + (n & 15)),
    nav: (st, n) => (st === 0xb0 && n >= 104 && n <= 111 ? n - 104 : -1),
    led: (slot, _c, lit, off) => [0x90, (slot >> 3) * 16 + (slot & 7), off ? 0x0c : lit ? 0x3c : 0x1c],
  },
  {
    id: 'apc-mini2', name: 'APC mini mk2', re: /APC mini mk2/i, size: 64, slot: apcSlot,
    nav: (st, n) => (st === 0x90 && n >= 100 && n <= 107 ? n - 100 : -1),
    led: (slot, c) => { const n = apcNote(slot); return SYX(0x47, 0x7f, 0x4f, 0x24, 0, 8, n, n, ...c.flatMap(bi)); },
  },
  {
    id: 'apc-mini', name: 'APC mini', re: /APC mini/i, size: 64, slot: apcSlot,
    nav: (st, n) => (st === 0x90 && n >= 64 && n <= 71 ? n - 64 : -1),
    led: (slot, _c, lit, off) => [0x90, apcNote(slot), off ? 0 : lit ? 1 : 5],
  },
  {
    // Pad deck 1 di kanal 8, deck 2 di kanal 10 (contoh: DDJ-400, DDJ-FLX4).
    id: 'ddj', name: 'Pioneer DJ / AlphaTheta DDJ', re: /DDJ-/i, size: 16,
    raw: (st, n) => (n > 7 ? -1 : st === 0x97 ? n : st === 0x99 ? n + 8 : -1),
    led: (slot, _c, lit) => [slot < 8 ? 0x97 : 0x99, slot & 7, lit ? 127 : 0],
  },
];
export const GENERIC = {
  id: 'gm', name: 'Pad MIDI standar (nada 36 sampai 51)', size: 16,
  slot: (st, n) => (st === 0x90 ? padFromGm(n) : -1),
};
export const profileFor = (name) => PROFILES.find((p) => p.re.test(name)) || GENERIC;

// Slot 64..71 dalam peta hasil Learn berarti tombol bank A..H.
export function decode(profile, learn, bytes) {
  const st = bytes[0], hi = st & 0xf0, n = bytes[1], v = bytes[2] ?? 0;
  if (hi !== 0x80 && hi !== 0x90 && hi !== 0xb0) return null;
  const on = hi === 0x80 ? false : v > 0;
  const norm = hi === 0x80 ? st | 0x10 : st;
  if (learn) {
    const s = learn[`${norm}:${n}`];
    if (s === undefined) { if (Object.values(learn).some((x) => x < 64)) return null; }
    else if (s >= 64) return on ? { nav: s - 64 } : null;
    else return { slot: s, size: Object.values(learn).some((x) => x > 15 && x < 64) ? 64 : 16, on, vel: v, key: `${norm}:${n}` };
  }
  const h = norm & 0xf0;
  const nav = profile.nav ? profile.nav(h, n) : -1;
  if (nav >= 0) return on ? { nav } : null;
  const slot = profile.raw ? profile.raw(norm, n) : profile.slot(h, n);
  return slot < 0 ? null : { slot, size: profile.size, on, vel: v, key: `${norm}:${n}` };
}

// Kuadran 8×8: kiri atas, kanan atas, kiri bawah, kanan bawah = 4 bank berurutan.
export function locate(slot, size, bank) {
  if (size !== 64) return [bank, slot];
  const r = slot >> 3, c = slot & 7;
  return [(bank & 4) + (r > 3 ? 2 : 0) + (c > 3 ? 1 : 0), (r & 3) * 4 + (c & 3)];
}

export const portKey = (name) => name.replace(/\b(MIDI)?(IN|OUT)\d*\b/gi, '').replace(/[()\s_-]+/g, ' ').trim().toLowerCase();
const LOOP = /loopmidi|loopback|\biac\b|virtual|mixgrid|network session|session \d/i;
export function defaultRole(port, inputs) {
  if (/midi through|\bDAW\b/i.test(port.name)) return 'off';
  if (port.dir === 'in') return LOOP.test(port.name) ? 'feedback' : 'controller';
  if (LOOP.test(port.name)) return 'app';
  return inputs.some((i) => portKey(i.name) === portKey(port.name)) ? 'led' : 'off';
}
