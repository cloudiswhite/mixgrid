// Pustaka suara MixGrid. Semua disintesis di sini, jadi bebas dipakai tanpa lisensi sampel.
// Setiap pembuat menerima sample rate dan mengembalikan satu kanal (mono) atau [kiri, kanan].
import { REC } from './rekaman.js';
const TAU = Math.PI * 2, sin = (p) => Math.sin(TAU * p), exp = Math.exp;
const env = (t, a, d) => (t < a ? t / a : exp(-(t - a) / d));
const saw = (x) => 2 * (x - Math.floor(x + 0.5)), sqr = (x, w = 0.5) => (x - Math.floor(x) < w ? 1 : -1);
const tanh = Math.tanh, st = (n) => Math.pow(2, n / 12);
let seed = 7;
const noise = () => ((seed = (seed * 16807) % 2147483647) / 1073741823.5) - 1;

function gen(sr, len, fn) { const o = new Float32Array(Math.floor(sr * len)); for (let i = 0; i < o.length; i++) o[i] = fn(i / sr, i); return o; }
// Osilator dengan nada yang berubah: f(t) dalam Hz, g(fase, t) menghasilkan sampel.
function osc(sr, len, f, g) { let p = 0; return gen(sr, len, (t) => { p += f(t) / sr; return g(p, t); }); }
const add = (...l) => { const o = new Float32Array(Math.max(...l.map((x) => x.length))); for (const x of l) for (let i = 0; i < x.length; i++) o[i] += x[i]; return o; };
const mul = (b, k) => b.map((v) => v * k);
// Filter state variable: lp, bp, hp. Cutoff boleh berupa fungsi waktu.
function svf(sr, buf, cut, res, mode) {
  let a = 0, b = 0; const k = 1 / res, o = new Float32Array(buf.length);
  for (let i = 0; i < buf.length; i++) {
    const f = typeof cut === 'function' ? cut(i / sr) : cut, g = Math.tan(Math.PI * Math.min(f, sr * 0.45) / sr);
    const v1 = (a + g * (buf[i] - b)) / (1 + g * (g + k)), v2 = b + g * v1;
    a = 2 * v1 - a; b = 2 * v2 - b;
    o[i] = mode === 'lp' ? v2 : mode === 'bp' ? v1 * k : buf[i] - k * v1 - v2;
  }
  return o;
}
const hiss = (sr, len, a, d) => gen(sr, len, (t) => noise() * env(t, a, d));

const kick = (f0, sweep, rate, dec, len, click = 0.3, drive = 1.2) => (sr) => add(
  osc(sr, len, (t) => f0 + sweep * exp(-t * rate), (p, t) => tanh(sin(p) * drive) * env(t, 0.0015, dec)),
  mul(svf(sr, hiss(sr, 0.03, 0.0005, 0.004), 2600, 0.8, 'hp'), click));
const snare = (f, body, tail, tone, bright) => (sr) => add(
  osc(sr, 0.35, (t) => f + f * 0.6 * exp(-t * 55), (p, t) => (sin(p) + 0.5 * sin(p * 1.58)) * tone * env(t, 0.001, body)),
  mul(svf(sr, hiss(sr, 0.45, 0.001, tail), bright, 0.8, 'hp'), 0.8));
const clap = (tail, f) => (sr) => svf(sr, gen(sr, 0.45, (t) => noise() * (t < 0.033 ? exp(-(t % 0.011) * 230) : exp(-(t - 0.033) / tail))), f, 1.1, 'bp').map((v) => v * 2);
const METAL = [2.0, 3.0, 4.16, 5.43, 6.79, 8.21];
const hat = (dec, len, cut, f = 540) => (sr) => svf(sr, gen(sr, len, (t) => (METAL.reduce((s, m) => s + sqr(t * f * m), 0) * 0.13 + noise() * 0.45) * env(t, 0.0008, dec)), cut, 0.8, 'hp');
const drum = (f, bend, rate, dec, slap = 0, over = 1.51) => (sr) => add(
  osc(sr, Math.min(1, dec * 7), (t) => f + bend * exp(-t * rate), (p, t) => (sin(p) + 0.28 * sin(p * over) * exp(-t * 30)) * env(t, 0.001, dec)),
  mul(svf(sr, hiss(sr, 0.05, 0.0005, 0.008), 1800, 1.2, 'bp'), slap));
const block = (f, r, dec) => (sr) => osc(sr, dec * 9, () => f, (p, t) => (sin(p) + 0.6 * sin(p * r)) * env(t, 0.0005, dec));

const bass = (shape, cut, res, dec, len = 1.2, f = 55) => (sr) => svf(sr, osc(sr, len, () => f, (p, t) => shape(p, t) * env(t, 0.004, dec) * Math.min(1, (len - t) * 40)), cut, res, 'lp').map((v) => tanh(v * 1.5));
// Akor stereo: setiap nada memakai dua osilator yang sedikit sumbang di kiri dan kanan.
const chord = (notes, wave, { a = 0.004, d = 0.4, len = 1.6, cut = 3000, res = 0.8, root = 220, det = 0.006 } = {}) => (sr) => [-1, 1].map((side) =>
  svf(sr, gen(sr, len, (t) => notes.reduce((s, n, i) => { const f = root * st(n); return s + wave(t * f * (1 + side * det) + i * 0.13, t) + 0.6 * wave(t * f * (1 - side * det * 0.6) + i * 0.31, t); }, 0) / notes.length * env(t, a, d) * Math.min(1, (len - t) * 25)), cut, res, 'lp'));
const fm = (ratio, index, idec, { d = 0.5, len = 1.5, root = 220, a = 0.002, notes = [0] } = {}) => (sr) => gen(sr, len, (t) => notes.reduce((s, n) => { const f = root * st(n); return s + sin(t * f + (index * exp(-t / idec) * sin(t * f * ratio)) / TAU); }, 0) / notes.length * env(t, a, d) * Math.min(1, (len - t) * 30));
// Senar dipetik (Karplus-Strong): derau pendek berputar di jalur sepanjang satu gelombang dan makin lembut tiap putaran.
const string = (f, len, bright, hold, pick, drive = 0) => (sr) => {
  const d = sr / f - 0.5, N = Math.floor(d), fr = d - N, ex = new Float32Array(N); let lp = 0; for (let i = 0; i < N; i++) { lp += (noise() - lp) * bright; ex[i] = lp; }
  const q = Math.max(1, Math.floor(N * pick)), line = new Float32Array(N + 1), o = new Float32Array(Math.floor(sr * len)); for (let i = 0; i < N; i++) line[i] = ex[i] - ex[(i - q + N) % N];
  let w = N, last = 0; const M = N + 1; for (let i = 0; i < o.length; i++) { const a = line[(w + 1) % M], b = line[(w + 2) % M], x = b * (1 - fr) + a * fr, y = (x + last) * 0.5 * hold; last = x; line[w] = y; w = (w + 1) % M; o[i] = (drive ? tanh(x * drive * 2) : x) * Math.min(1, (o.length - i) / (sr * len * 0.25), (i + 1) / 40); }
  return o;
};
const sine = (p) => sin(p), organ = (p) => (sin(p) + 0.6 * sin(p * 2) + 0.35 * sin(p * 3) + 0.2 * sin(p * 4)) * 0.6;
const wide = (make) => (sr) => { const m = make(sr), n = Math.floor(sr * 0.011), r = new Float32Array(m.length); for (let i = 0; i < m.length; i++) r[i] = m[i] * 0.55 + (i >= n ? m[i - n] : 0) * 0.55; return [m, r]; };

// ---------- Pad ibadah ----------
// Tiap nada disebar sebagai pita sempit di spektrum lalu diubah menjadi gelombang (metode PADsynth).
// Hasilnya berulang sempurna, jadi pad bisa ditahan selama apa pun tanpa sambungan yang terdengar.
const LONG = 1 << 18;
function ifft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const h = len >> 1, c = new Float64Array(h), s = new Float64Array(h);
    for (let k = 0; k < h; k++) { c[k] = Math.cos(TAU * k / len); s[k] = Math.sin(TAU * k / len); }
    for (let i = 0; i < n; i += len) for (let k = 0; k < h; k++) {
      const a = i + k, b = a + h, x = re[b] * c[k] - im[b] * s[k], y = re[b] * s[k] + im[b] * c[k];
      re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
    }
  }
}
// notes: [semitone dari C3, kekuatan]. Hanya nada dasar, kuint, dan oktaf: cocok untuk lagu mayor maupun minor.
// amp(h, f): kekuatan harmonik ke-h di frekuensi f. width: lebar pita dalam sen, makin lebar makin seperti ansambel.
const drone = (notes, amp, width) => (sr) => even(spread(sr, notes, amp, width, 0.45));
function spread(sr, notes, amp, width, blend) {
  const mag = new Float64Array(LONG / 2), hz = sr / LONG;
  for (const [semi, vol] of notes) for (let h = 1; h < 90; h++) {
    const f = 130.813 * st(semi) * h; if (f > 11000) break;
    const g = vol * amp(h, f); if (g < 1e-4) continue;
    const w = Math.max(0.35, (Math.pow(2, width / 1200) - 1) * f * Math.pow(h, -0.2)) / hz, c = f / hz;
    for (let k = Math.max(1, Math.floor(c - w * 3)); k <= c + w * 3; k++) mag[k] += g * exp(-(((k - c) / w) ** 2)) / Math.sqrt(w);
  }
  const re = new Float64Array(LONG), im = new Float64Array(LONG);
  // Satu transformasi menghasilkan dua kanal yang bebas satu sama lain: bagian nyata kiri, bagian khayal kanan.
  for (let k = 1; k < LONG / 2; k++) if (mag[k]) { const a = TAU * (noise() + 1) / 2, b = TAU * (noise() + 1) / 2, m = mag[k];
    re[k] = m * (Math.cos(a) - Math.sin(b)); im[k] = m * (Math.sin(a) + Math.cos(b)); re[LONG - k] = m * (Math.cos(a) + Math.sin(b)); im[LONG - k] = m * (Math.cos(b) - Math.sin(a)); }
  ifft(re, im);
  // Sebagian kanan dicampur ke kiri dan sebaliknya supaya tetap utuh di speaker mono.
  return [Float32Array.from(re, (v, i) => v + blend * im[i]), Float32Array.from(im, (v, i) => v + blend * re[i])];
}
function even(out) {
  // Meratakan naik turunnya volume, dihitung melingkar supaya titik sambungnya tetap mulus.
  const N = 64, B = LONG / N, e = Array.from({ length: N }, (_, b) => { let s = 0; for (let i = b * B; i < (b + 1) * B; i++) s += out[0][i] ** 2 + out[1][i] ** 2; return s; });
  const g = e.map((_, b) => { let s = 0, w = 0; for (let k = -4; k <= 4; k++) { const q = exp(-k * k / 5); s += q * e[(b + k + N) % N]; w += q; } return Math.pow(s / w, -0.42); });
  for (const c of out) for (let i = 0; i < LONG; i++) { const x = i / B - 0.5 + N, b = Math.floor(x), f = x - b; c[i] *= g[b % N] * (1 - f) + g[(b + 1) % N] * f; }
  return out;
}
// Pad Pro: beberapa lapisan suara yang bergantian menguat perlahan. Kiri dan kanan bergerak di waktu berbeda,
// jadi bunyinya terus berubah dan terasa lebar. Tiap lapisan: { amp, width, vol, move: fase gerak 0..1, atau null kalau diam }.
const layered = (notes, layers) => (sr) => {
  const out = [new Float32Array(LONG), new Float32Array(LONG)];
  for (const { amp, width, vol = 1, move = null, notes: own, rate = 1, depth = 1, sharp = 1 } of layers) {
    const s = spread(sr, own || notes, amp, width, 0.2); let e = 0; for (const c of s) for (let i = 0; i < LONG; i += 7) e += c[i] * c[i];
    const k = vol / Math.sqrt(e * 7 / LONG / 2);
    s.forEach((c, ch) => { for (let i = 0; i < LONG; i++) out[ch][i] += c[i] * k * (move === null ? 1 : 1 - depth + depth * Math.pow(0.5 - 0.5 * Math.cos(TAU * (rate * i / LONG + move + ch * 0.18)), sharp)); });
  }
  return even(out);
};
const soft = (cut, slope) => (h, f) => Math.pow(h, -1.1) / (1 + Math.pow(f / cut, slope));
const peak = (f, c, w) => exp(-(((f - c) / w) ** 2));
const airy = (c, w) => (h, f) => Math.pow(h, -0.35) * peak(f, c, w);
const vowel = (forms) => (h, f) => Math.pow(h, -0.3) * (0.05 / (1 + (f / 700) ** 2) + forms.reduce((s, [c, w, a]) => s + a * peak(f, c, w), 0));
const bowed = (cut) => (h, f) => Math.pow(h, -0.85) * (1 + 0.5 * peak(f, 480, 160) + 0.7 * peak(f, 1250, 380) + 0.4 * peak(f, 2900, 700)) / (1 + Math.pow(f / cut, 2.4));
// Gergaji dan pulsa sekaligus, seperti osilator synth analog tahun 80-an.
const sawpulse = (cut, slope) => (h, f) => (1 / h + (h % 2 ? 0.6 / h : 0)) / (1 + Math.pow(f / cut, slope));
const OCT = [[0, 1], [12, 0.45], [-12, 0.4]];
const OPEN = [[-12, 0.8], [0, 1], [7, 0.55], [12, 0.6]];
const bellTone = (f, parts, len) => (sr) => gen(sr, len, (t) => parts.reduce((s, [r, a, d]) => s + a * sin(t * f * r) * exp(-t / d), 0) * Math.min(1, t / 0.002, (len - t) * 4));

const MIN7 = [0, 3, 7, 10], MAJ7 = [0, 4, 7, 11], MIN = [0, 3, 7, 12];
const L = [
  // Kick
  ['kick', 'Kick', 'Kick', kick(46, 190, 34, 0.13, 0.5)], ['kick-house', 'Kick house', 'Kick', kick(50, 230, 42, 0.17, 0.55, 0.45, 1.6)],
  ['kick-techno', 'Kick techno', 'Kick', kick(44, 260, 30, 0.2, 0.6, 0.25, 2.6)], ['kick-808', 'Kick 808', 'Kick', kick(43, 90, 22, 0.42, 1.6, 0.12, 1.3)],
  ['kick-dnb', 'Kick DnB', 'Kick', kick(58, 320, 60, 0.09, 0.35, 0.6, 2)], ['kick-lofi', 'Kick lo-fi', 'Kick', (sr) => svf(sr, kick(52, 120, 28, 0.12, 0.4, 0.2, 2)(sr), 1400, 0.7, 'lp')],
  ['kick-empuk', 'Kick empuk', 'Kick', kick(48, 80, 20, 0.15, 0.5, 0.05, 1)],
  ['kick-keras', 'Kick keras', 'Kick', (sr) => osc(sr, 0.55, (t) => 52 + 280 * exp(-t * 32), (p, t) => tanh(sin(p) * 7 * exp(-t * 3)) * env(t, 0.001, 0.22) * Math.min(1, (0.55 - t) * 30))],
  // Snare dan clap
  ['snare', 'Snare', 'Snare', snare(185, 0.05, 0.075, 0.6, 1500)], ['snare-tebal', 'Snare tebal', 'Snare', snare(160, 0.09, 0.12, 0.85, 900)],
  ['snare-dnb', 'Snare DnB', 'Snare', snare(210, 0.06, 0.09, 0.9, 1900)], ['snare-trap', 'Snare trap', 'Snare', snare(230, 0.03, 0.13, 0.45, 2600)],
  ['snare-lofi', 'Snare lo-fi', 'Snare', (sr) => svf(sr, snare(175, 0.06, 0.07, 0.7, 700)(sr), 3800, 0.7, 'lp')],
  ['clap', 'Clap', 'Snare', clap(0.07, 1300)], ['clap-lebar', 'Clap lebar', 'Snare', wide(clap(0.13, 1500))], ['snap', 'Snap', 'Snare', clap(0.025, 2300)], ['rim', 'Rim', 'Snare', block(1720, 0.47, 0.012)],
  // Hi-hat dan cymbal
  ['hatc', 'Hat tutup', 'Hat', hat(0.02, 0.1, 7000)], ['hato', 'Hat buka', 'Hat', hat(0.14, 0.5, 6500)], ['hat-tipis', 'Hat tipis', 'Hat', hat(0.012, 0.07, 9500, 700)],
  ['hat-trap', 'Hat trap', 'Hat', hat(0.028, 0.12, 8200, 620)], ['hat-lofi', 'Hat lo-fi', 'Hat', (sr) => svf(sr, hat(0.03, 0.14, 4500)(sr), 8000, 0.7, 'lp')],
  ['ride', 'Ride', 'Hat', (sr) => add(hat(0.4, 1.3, 5200, 480)(sr), mul(block(3120, 1.34, 0.08)(sr), 0.12))], ['crash', 'Crash', 'Hat', wide(hat(0.5, 1.8, 3800, 430))],
  // Perkusi
  ['shaker', 'Shaker', 'Perkusi', (sr) => svf(sr, gen(sr, 0.14, (t) => noise() * Math.min(1, t / 0.02) * exp(-t / 0.035)), 6000, 1, 'bp').map((v) => v * 2)],
  ['tamborin', 'Tamborin', 'Perkusi', hat(0.06, 0.25, 7600, 910)], ['cowbell', 'Cowbell', 'Perkusi', (sr) => svf(sr, gen(sr, 0.4, (t) => (sqr(t * 540) + sqr(t * 800)) * 0.4 * env(t, 0.001, 0.09)), 1400, 1.2, 'bp').map((v) => v * 1.6)],
  ['tomlo', 'Tom rendah', 'Perkusi', drum(88, 60, 18, 0.14, 0.1)], ['tomhi', 'Tom tinggi', 'Perkusi', drum(160, 90, 20, 0.1, 0.1)],
  ['conga', 'Conga', 'Perkusi', drum(205, 30, 40, 0.11, 0.35)], ['conga-slap', 'Conga slap', 'Perkusi', drum(320, 60, 60, 0.04, 1.1)], ['bongo', 'Bongo', 'Perkusi', drum(410, 50, 50, 0.06, 0.4)],
  ['clave', 'Clave', 'Perkusi', block(2480, 1.01, 0.02)], ['woodblock', 'Woodblock', 'Perkusi', block(920, 1.52, 0.022)],
  // Kendang: dasar synth yang meniru ketipung dan kendang koplo
  ['kendang-dang', 'Kendang dang', 'Kendang', drum(118, 55, 14, 0.2, 0.2)], ['kendang-dut', 'Kendang dut', 'Kendang', (sr) => osc(sr, 0.55, (t) => 78 + 62 * Math.min(1, t * 7), (p, t) => tanh(sin(p) * 1.5) * env(t, 0.003, 0.17))],
  ['kendang-tak', 'Kendang tak', 'Kendang', drum(520, 90, 70, 0.035, 1.2)], ['kendang-tung', 'Kendang tung', 'Kendang', drum(265, 25, 30, 0.13, 0.25)], ['kendang-pak', 'Kendang pak', 'Kendang', drum(330, 120, 80, 0.025, 1.7)],
  ['ketipung', 'Ketipung', 'Kendang', drum(390, 40, 35, 0.075, 0.5)],
  // Bass
  ['bass', 'Bass', 'Bass', bass((p, t) => sin(p) + 0.5 * saw(p) * exp(-t * 5), 900, 0.8, 0.6, 1.4)], ['bass-sub', 'Bass sub', 'Bass', bass((p) => sin(p) + 0.12 * sin(p * 2), 400, 0.7, 0.9, 1.6)],
  ['bass-808', 'Bass 808', 'Bass', (sr) => osc(sr, 1.8, (t) => 55 + 60 * exp(-t * 45), (p, t) => tanh(sin(p) * 2.2) * 0.85 * env(t, 0.002, 0.7) * Math.min(1, (1.8 - t) * 20))],
  ['bass-pluck', 'Bass pluck', 'Bass', bass((p) => saw(p) * 0.6 + sqr(p) * 0.4, (t) => 180 + 2200 * exp(-t * 16), 2, 0.22, 0.8)], ['bass-acid', 'Bass acid', 'Bass', bass((p) => saw(p), (t) => 220 + 2600 * exp(-t * 11), 7, 0.28, 0.8)],
  ['bass-reese', 'Bass reese', 'Bass', bass((p, t) => (saw(p) + saw(p * 1.008) + saw(p * 0.493 + 0.2 * sin(t * 0.7))) * 0.45, 720, 1.2, 1.2, 1.8)],
  ['bass-koplo', 'Bass koplo', 'Bass', bass((p) => sin(p) + 0.4 * sin(p * 2) + 0.2 * saw(p), (t) => 300 + 900 * exp(-t * 20), 1.2, 0.3, 0.9)],
  ['bass-jari', 'Bass jari', 'Bass', string(55, 1.8, 0.35, 0.998, 0.13, 2.2)], ['bass-slap', 'Bass slap', 'Bass', string(55, 1.2, 0.95, 0.995, 0.08, 1.8)],
  ['bass-log', 'Log drum', 'Bass', (sr) => osc(sr, 1.1, (t) => 55 * (1 + 0.9 * exp(-t * 60)), (p, t) => tanh((sin(p) + 0.35 * sin(p * 2) * exp(-t * 14)) * 2.4) * env(t, 0.002, 0.24) * Math.min(1, (1.1 - t) * 30))],
  ['bass-donk', 'Bass donk', 'Bass', (sr) => osc(sr, 0.5, () => 55, (p, t) => (sin(p + 0.9 * exp(-t * 26) * sin(p * 3)) + 0.4 * sin(p * 2) * exp(-t * 9)) * env(t, 0.001, 0.13) * Math.min(1, (0.5 - t) * 40))],
  ['bass-synthwave', 'Bass synthwave', 'Bass', bass((p) => saw(p) * 0.5 + saw(p * 1.006) * 0.5 + 0.4 * sin(p), (t) => 260 + 1500 * exp(-t * 9), 1.6, 0.3, 0.8)],
  // Akor dan kunci
  ['gitar-bersih', 'Gitar bersih', 'Melodi', wide(string(220, 2.2, 0.55, 0.9975, 0.18))], ['gitar-nilon', 'Gitar nilon', 'Melodi', string(220, 2, 0.28, 0.997, 0.27)], ['gitar-funk', 'Gitar funk', 'Melodi', string(220, 0.35, 0.8, 0.965, 0.12)],
  ['chord', 'Chord', 'Akor', chord(MIN7, saw, { d: 0.4 })], ['stab-house', 'Stab house', 'Akor', chord(MIN7, saw, { d: 0.14, len: 0.6, cut: (t) => 700 + 4200 * exp(-t * 14), res: 1.3 })],
  ['stab-techno', 'Stab techno', 'Akor', chord([0, 3, 7], saw, { d: 0.11, len: 0.5, cut: (t) => 400 + 2400 * exp(-t * 18), res: 3 })], ['stab-mayor', 'Stab mayor', 'Akor', chord(MAJ7, saw, { d: 0.18, len: 0.7, cut: 2600 })],
  ['piano-house', 'Piano house', 'Akor', fm(1, 2.4, 0.12, { notes: MIN, d: 0.35, len: 1.2 })], ['organ', 'Organ', 'Akor', chord(MIN, organ, { d: 0.7, len: 1.4, cut: 5000, det: 0.002 })],
  ['rhodes', 'Rhodes', 'Akor', fm(14, 0.5, 0.05, { notes: MIN7, d: 0.8, len: 2.2 })], ['rhodes-mayor', 'Rhodes mayor', 'Akor', fm(14, 0.5, 0.05, { notes: MAJ7, d: 0.8, len: 2.2 })],
  ['pad-hangat', 'Pad hangat', 'Akor', chord(MIN7, saw, { a: 0.35, d: 2.4, len: 3.6, cut: 1100 })], ['pad-cerah', 'Pad cerah', 'Akor', chord(MAJ7, saw, { a: 0.25, d: 2.4, len: 3.6, cut: 2600 })],
  // Melodi: satu nada, dasar A
  ['pluck', 'Pluck', 'Melodi', chord([0], saw, { d: 0.16, len: 0.7, cut: (t) => 600 + 5200 * exp(-t * 18), res: 1.4, root: 440 })], ['bell', 'Bell', 'Melodi', fm(3.5, 2.2, 0.35, { root: 440, d: 0.55, len: 1.8 })],
  ['lead', 'Lead', 'Melodi', chord([0], (p) => sqr(p, 0.42) * 0.6 + saw(p) * 0.4, { a: 0.01, d: 0.6, len: 1.1, cut: 3400, root: 440 })], ['suling', 'Suling', 'Melodi', (sr) => osc(sr, 1.2, (t) => 440 * (1 + 0.006 * sin(5.4 * t) * Math.min(1, t * 4)), (p, t) => (sin(p) + 0.18 * sin(p * 2) + noise() * 0.05) * Math.min(1, t * 22, (1.2 - t) * 9) * 0.7)],
  ['kalimba', 'Kalimba', 'Melodi', fm(5.4, 1.1, 0.03, { root: 440, d: 0.3, len: 1.1 })], ['orgen', 'Orgen tunggal', 'Melodi', chord([0], (p, t) => organ(p) * (1 + 0.12 * sin(6 * t)), { a: 0.008, d: 1, len: 1, cut: 5200, root: 440, det: 0.003 })],
  // Efek
  ['siren', 'Sirene', 'Efek', (sr) => osc(sr, 3, (t) => 760 + 330 * sin(2.2 * t), (p, t) => sin(p) * 0.55 * Math.min(1, t * 90, (3 - t) * 20))], ['laser', 'Laser', 'Efek', (sr) => osc(sr, 0.4, (t) => 180 + 3200 * exp(-t * 13), (p, t) => saw(p) * 0.5 * env(t, 0.001, 0.12))],
  ['horn', 'Horn', 'Efek', wide((sr) => osc(sr, 0.9, (t) => 312 - 18 * exp(-t * 30), (p, t) => tanh((saw(p) + saw(p * 1.26) + saw(p * 1.5)) * 0.9) * 0.5 * Math.min(1, t * 120, (0.9 - t) * 9)))],
  ['riser', 'Riser', 'Efek', wide((sr) => osc(sr, 3, (t) => 140 * Math.pow(2, t * 1.4), (p, t) => (saw(p) * 0.35 + noise() * 0.25 * (t / 3)) * (0.25 + t / 4) * Math.min(1, (3 - t) * 40)))],
  ['riser-noise', 'Riser noise', 'Efek', wide((sr) => svf(sr, gen(sr, 4, (t) => noise() * Math.pow(t / 4, 1.6) * Math.min(1, (4 - t) * 60)), (t) => 300 * Math.pow(2, t * 1.35), 2.2, 'bp').map((v) => v * 2.4))],
  ['downlifter', 'Downlifter', 'Efek', wide((sr) => svf(sr, gen(sr, 3, (t) => noise() * exp(-t / 1.1) * Math.min(1, t * 300)), (t) => 9000 * exp(-t * 1.5) + 120, 1.6, 'bp').map((v) => v * 2))],
  ['impact', 'Impact', 'Efek', wide((sr) => add(kick(34, 120, 14, 0.7, 2.6, 0.4, 2)(sr), mul(svf(sr, hiss(sr, 2.6, 0.002, 0.6), 1400, 0.8, 'lp'), 0.6)))], ['sub-drop', 'Sub drop', 'Efek', (sr) => osc(sr, 2.2, (t) => 28 + 90 * exp(-t * 1.6), (p, t) => tanh(sin(p) * 1.4) * Math.min(1, t * 60, (2.2 - t) * 3))],
  ['zap', 'Zap', 'Efek', (sr) => osc(sr, 0.18, (t) => 90 + 5200 * exp(-t * 45), (p, t) => sin(p) * env(t, 0.001, 0.05))], ['cymbal-balik', 'Cymbal balik', 'Efek', (sr) => { const b = hat(0.5, 1.6, 3600, 430)(sr); return Float32Array.from(b).reverse(); }],
  ['vinyl-stop', 'Vinyl stop', 'Efek', (sr) => osc(sr, 0.9, (t) => 330 * Math.pow(Math.max(0, 1 - t / 0.9), 1.6), (p, t) => tanh((saw(p) + saw(p * 1.5)) * 0.8) * 0.6 * Math.min(1, (0.9 - t) * 12))], ['scratch', 'Scratch', 'Efek', (sr) => svf(sr, gen(sr, 0.34, (t) => (noise() * 0.7 + saw(t * 180) * 0.5) * Math.abs(sin(t * 2.95))), (t) => 700 + 2600 * Math.abs(sin(t * 2.95)), 2.5, 'bp').map((v) => v * 2)],
  ['blip', 'Blip', 'Efek', (sr) => osc(sr, 0.09, () => 1320, (p, t) => sqr(p, 0.3) * 0.5 * env(t, 0.001, 0.03))],
  // Ibadah: pad panjang bernada C, dan beberapa bunyi pelengkap
  ['ibadah-hangat', 'Pad hangat ibadah', 'Ibadah', drone(OPEN, soft(700, 2.2), 14)],
  ['ibadah-shimmer', 'Pad shimmer', 'Ibadah', drone([...OPEN, [19, 0.3], [24, 0.6], [31, 0.28], [36, 0.3]], soft(1500, 1.8), 20)],
  ['ibadah-suara', 'Paduan suara', 'Ibadah', drone([[0, 1], [7, 0.6], [12, 0.8], [19, 0.25]], (h, f) => Math.pow(h, -0.5) * (0.12 / (1 + (f / 900) ** 2) + peak(f, 620, 210) + 0.55 * peak(f, 1080, 220) + 0.2 * peak(f, 2650, 420)), 26)],
  ['ibadah-organ', 'Organ gereja', 'Ibadah', drone([[-12, 0.7], [0, 1], [12, 0.7], [7, 0.3]], (h, f) => ([0, 1, 0.75, 0.3, 0.5, 0.1, 0.18, 0.04, 0.22][h] || 0) / (1 + (f / 3200) ** 2), 3)],
  ['ibadah-string', 'String lembut', 'Ibadah', drone([[0, 1], [7, 0.5], [12, 0.85], [24, 0.25]], (h, f) => Math.pow(h, -0.9) / (1 + (f / 2300) ** 2), 18)],
  ['ibadah-dalam', 'Drone dalam', 'Ibadah', drone([[-12, 1], [0, 0.6], [-5, 0.25]], soft(320, 2.4), 9)],
  ['lonceng', 'Lonceng gereja', 'Ibadah', bellTone(261.63, [[0.5, 0.6, 2.6], [1, 1, 1.9], [1.19, 0.55, 1.3], [1.5, 0.35, 1], [2, 0.7, 0.9], [2.74, 0.3, 0.5], [3.76, 0.2, 0.3], [5.4, 0.12, 0.15]], 6)],
  ['chime', 'Chime', 'Ibadah', wide((sr) => { const o = new Float32Array(Math.floor(sr * 4)); for (let n = 0; n < 26; n++) { const at = Math.floor(sr * (n * 0.055 + 0.004 * noise())), f = 1500 * Math.pow(2, n / 13); for (let i = at; i < o.length; i++) { const t = (i - at) / sr; if (t > 1.6) break; o[i] += (sin(f * t) + 0.4 * sin(f * 2.76 * t)) * exp(-t / 0.35) * Math.min(1, t * 900); } } return o; })],
  ['swell', 'Swell simbal', 'Ibadah', wide((sr) => svf(sr, gen(sr, 5, (t) => noise() * (t < 3 ? Math.pow(t / 3, 2.4) : exp(-(t - 3) / 0.7)) * (1 + 0.15 * sin(t * 13))), (t) => 2200 + 4200 * Math.min(1, t / 3), 0.7, 'hp'))],
  // Pad Pro: satu nada beserta oktafnya, jadi bisa dimainkan sebagai akor apa pun
  ['pro-analog', 'Analog mewah', 'Pad Pro', layered(OCT, [{ amp: soft(650, 2.4), width: 12 }, { amp: soft(2100, 2.6), width: 19, vol: 0.55, move: 0.1 }, { amp: airy(3600, 1500), width: 26, vol: 0.12, move: 0.55 }])],
  ['pro-string', 'String sinematik', 'Pad Pro', layered([[0, 1], [12, 0.7], [-12, 0.35]], [{ amp: bowed(2600), width: 17 }, { amp: bowed(4600), width: 24, vol: 0.5, move: 0.3 }, { amp: bowed(3400), width: 21, vol: 0.4, move: 0.8, notes: [[12, 1], [24, 0.5]] }])],
  ['pro-koor', 'Koor megah', 'Pad Pro', layered([[0, 1], [12, 0.7]], [{ amp: vowel([[430, 110, 1], [820, 130, 0.45], [2500, 300, 0.08]]), width: 22 }, { amp: vowel([[720, 150, 1], [1150, 170, 0.6], [2800, 380, 0.2]]), width: 27, vol: 0.85, move: 0.15 }, { amp: airy(5200, 2200), width: 60, vol: 0.05, move: 0.6 }])],
  ['pro-kaca', 'Kaca berkilau', 'Pad Pro', layered(OCT, [{ amp: soft(520, 2), width: 10 }, { amp: (h, f) => ([0, 0.5, 0.8, 0.15, 0.9, 0.1, 0.25, 0.1, 0.7, 0, 0.1, 0, 0.2, 0, 0, 0, 0.35][h] || 0) / (1 + (f / 4200) ** 2), width: 9, vol: 0.55, move: 0, notes: [[12, 1], [19, 0.18], [24, 0.7]] }, { amp: (h) => (h < 4 ? 1 / h : 0), width: 16, vol: 0.28, move: 0.5, notes: [[36, 1], [24, 0.8]] }])],
  ['pro-udara', 'Udara lembut', 'Pad Pro', layered([[0, 1], [12, 0.6]], [{ amp: soft(480, 2), width: 14 }, { amp: airy(1700, 900), width: 85, vol: 0.32, move: 0.2 }, { amp: airy(4200, 1800), width: 110, vol: 0.12, move: 0.7 }])],
  ['pro-sapuan', 'Sapuan filter', 'Pad Pro', layered(OCT, [{ amp: soft(420, 3), width: 13 }, { amp: airy(900, 420), width: 18, vol: 0.75, move: 0 }, { amp: airy(1900, 700), width: 20, vol: 0.55, move: 0.33 }, { amp: airy(3400, 1100), width: 22, vol: 0.3, move: 0.66 }])],
  ['pro-brass', 'Brass lembut', 'Pad Pro', layered([[0, 1], [-12, 0.4], [12, 0.25]], [{ amp: (h, f) => Math.pow(h, -0.55) / (1 + Math.pow(f / 950, 3.2)), width: 10 }, { amp: (h, f) => Math.pow(h, -0.5) / (1 + Math.pow(f / 2000, 3.5)), width: 13, vol: 0.5, move: 0.4 }])],
  ['pro-malam', 'Hangat malam', 'Pad Pro', layered([[0, 1], [-12, 0.7], [12, 0.25]], [{ amp: soft(330, 2.6), width: 11 }, { amp: soft(900, 2.8), width: 17, vol: 0.4, move: 0.25 }])],
  // Gaya keyboard: disintesis dari nol dengan meniru cara kerja synth klasiknya, bukan rekaman suara pabrik.
  ['pro-r-chorus', 'Chorus 80-an', 'Gaya Roland', layered([[0, 1], [-12, 0.5]], [{ amp: sawpulse(1300, 2.6), width: 9 }, { amp: sawpulse(2600, 3), width: 21, vol: 0.6, move: 0, rate: 5, depth: 0.45 }, { amp: sawpulse(2600, 3), width: 21, vol: 0.45, move: 0.5, rate: 5, depth: 0.45, notes: [[12, 1]] }])],
  ['pro-r-fantasi', 'Lonceng fantasi', 'Gaya Roland', layered(OCT, [{ amp: soft(800, 2.2), width: 15 }, { amp: airy(2400, 1100), width: 24, vol: 0.32, move: 0.2 }, { amp: vowel([[600, 160, 1], [1050, 200, 0.5]]), width: 24, vol: 0.4, move: 0.7 }]), { sound: 'bell', semi: 3, gain: 0.4 }],
  ['pro-r-hangat', 'String analog hangat', 'Gaya Roland', layered([[0, 1], [12, 0.6], [-12, 0.3]], [{ amp: soft(1200, 2), width: 20 }, { amp: bowed(2400), width: 28, vol: 0.55, move: 0.35 }])],
  ['pro-y-fm', 'FM kristal', 'Gaya Yamaha', layered([[0, 1], [12, 0.5]], [{ amp: (h) => [0, 1, 0.35, 0.22, 0.08, 0.1][h] || 0, width: 7 }, { amp: (h) => [0, 0, 0.2, 0.3, 0.5, 0.35, 0.2, 0.28, 0.12, 0.16][h] || 0, width: 8, vol: 0.38, move: 0.1, rate: 2 }, { amp: (h) => [0, 0, 0, 0, 0, 0.2, 0, 0.3, 0, 0.25, 0, 0.2, 0, 0.12][h] || 0, width: 9, vol: 0.16, move: 0.6, rate: 3 }]), { sound: 'rhodes-satu', semi: 3, gain: 0.3 }],
  ['pro-y-brass', 'Brass film', 'Gaya Yamaha', layered([[0, 1], [-12, 0.55]], [{ amp: (h, f) => Math.pow(h, -0.75) / (1 + Math.pow(f / 1100, 2.8)), width: 13 }, { amp: (h, f) => Math.pow(h, -0.6) * (0.4 + peak(f, 1700, 600)) / (1 + Math.pow(f / 2600, 3)), width: 18, vol: 0.65, move: 0.1 }])],
  ['pro-y-orkestra', 'Orkestra bernapas', 'Gaya Yamaha', layered([[0, 1], [12, 0.75], [-12, 0.45]], [{ amp: bowed(2200), width: 19 }, { amp: bowed(5200), width: 26, vol: 0.45, move: 0.2 }, { amp: airy(3800, 1700), width: 70, vol: 0.09, move: 0.65 }, { amp: vowel([[500, 140, 1], [900, 180, 0.4]]), width: 24, vol: 0.4, move: 0.8 }])],
  ['pro-n-analog', 'Analog jernih', 'Gaya Nord', layered(OCT, [{ amp: (h, f) => 1 / h / (1 + Math.pow(f / 1500, 3.4)), width: 8 }, { amp: (h, f) => 1 / h / (1 + Math.pow(f / 4200, 3)), width: 14, vol: 0.55, move: 0.15 }])],
  ['pro-n-tape', 'String pita lawas', 'Gaya Nord', layered([[0, 1], [12, 0.55]], [{ amp: (h, f) => bowed(2000)(h, f) * (f < 260 ? 0.5 : 1), width: 16 }, { amp: (h, f) => airy(1300, 500)(h, f), width: 24, vol: 0.4, move: 0.3, rate: 3, depth: 0.7 }])],
  ['pro-n-lebar', 'Supersaw lebar', 'Gaya Nord', layered([[0, 1], [12, 0.7]], [{ amp: (h, f) => 1 / h / (1 + Math.pow(f / 5200, 2.4)), width: 30 }, { amp: airy(5200, 2400), width: 34, vol: 0.18, move: 0.4 }])],
  ['pro-k-semesta', 'Semesta', 'Gaya Korg', layered(OCT, [{ amp: vowel([[480, 120, 1], [980, 170, 0.5], [2600, 350, 0.1]]), width: 21 }, { amp: airy(1500, 600), width: 20, vol: 0.5, move: 0 }, { amp: airy(3800, 1200), width: 24, vol: 0.28, move: 0.4 }]), { sound: 'bell', semi: -9, gain: 0.35 }],
  ['pro-k-gelombang', 'Gelombang berurut', 'Gaya Korg', layered(OCT, [{ amp: soft(600, 2.2), width: 12 }, { amp: (h) => (h % 2 ? 1 / h : 0) * (h < 14), width: 13, vol: 0.55, move: 0, rate: 6, sharp: 4 }, { amp: airy(2200, 700), width: 15, vol: 0.5, move: 0.33, rate: 6, sharp: 4 }, { amp: (h) => [0, 0, 1, 0, 0.8, 0, 0, 0, 0.5][h] || 0, width: 11, vol: 0.5, move: 0.66, rate: 6, sharp: 4 }])],
  ['pro-k-ensemble', 'Ensemble klasik', 'Gaya Korg', layered([[0, 1], [12, 0.8], [24, 0.3]], [{ amp: sawpulse(2300, 2.2), width: 23 }, { amp: sawpulse(3600, 2.4), width: 30, vol: 0.5, move: 0.25, rate: 4, depth: 0.6 }])],
  ['rhodes-satu', 'Piano elektrik FM', 'Melodi', fm(14, 0.7, 0.05, { root: 440, d: 0.8, len: 2.2 })],
];
export const BRANDS = ['Gaya Roland', 'Gaya Yamaha', 'Gaya Nord', 'Gaya Korg'];
// Pad bernada: ikut nada dasar set dan bisa dimainkan sebagai akor.
export const isPro = (id) => /^(pro-|v:)/.test(id || '');
// Nada MIDI yang berbunyi saat pad ada di posisi 0. Alat bernada tinggi diberi dasar lebih tinggi supaya tetap di jangkauan aslinya.
const BASE = { 'r-sax': 57, 'r-glock': 81, 'r-kalimba': 69, 'r-handchime': 69, 'r-recorder': 69, 'r-harmonika': 69, 'r-balafon': 69, 'r-lonceng': 60 };
// rec = rekaman asli. zones: [nada direkam, kekuatan pukulan minimum].
export const SOUNDS = Object.fromEntries([
  ...Object.entries(REC).map(([id, [name, cat, zones]]) => [id, { name, cat, rec: true, zones, base: isPro(id) ? 48 : BASE[id] ?? 57, loop: isPro(id) }]),
  ...L.map(([id, name, cat, make, hit]) => [id, { name, cat, make, hit, loop: /^(ibadah|pro)-/.test(id) }]),
]);
// Memilih rekaman: lapisan sesuai kerasnya pukulan, lalu nada terdekat, lalu bergiliran supaya pukulan beruntun tidak terdengar seperti mesin.
export function zoneOf(s, semi, hard, turn = 0) {
  const top = Math.max(...s.zones.filter((z) => z[1] <= hard).map((z) => z[1])), want = s.base + semi, far = (i) => (s.zones[i][0] ? Math.abs(s.zones[i][0] - want) : 0);
  const fit = s.zones.map((_, i) => i).filter((i) => s.zones[i][1] === top), near = Math.min(...fit.map(far)), same = fit.filter((i) => far(i) === near), i = same[turn % same.length];
  return { i, semi: s.zones[i][0] ? want - s.zones[i][0] : semi };
}

// Tingkat per kategori supaya kit langsung seimbang tanpa menyetel volume satu per satu.
export const LEVEL = { 'Alat musik': 0.72, Kick: 0.8, Snare: 0.62, Hat: 0.45, Perkusi: 0.55, Kendang: 0.65, Bass: 0.55, Akor: 0.55, Melodi: 0.42, Efek: 0.55, Ibadah: 0.5, 'Pad Pro': 0.5, 'Gaya Roland': 0.5, 'Gaya Yamaha': 0.5, 'Gaya Nord': 0.5, 'Gaya Korg': 0.5 };
// Menyamakan puncak, membuang DC, dan menghaluskan ujung supaya tidak ada bunyi klik.
export function render(id, sr = 44100) {
  seed = 7 + id.length * 131 + id.charCodeAt(0) * 17;
  const raw = SOUNDS[id].make(sr), ch = Array.isArray(raw) ? raw : [raw];
  let peak = 0;
  for (const c of ch) { let m = 0; for (const v of c) m += v; m /= c.length; for (let i = 0; i < c.length; i++) { c[i] -= m * (SOUNDS[id].loop ? 1 : Math.min(1, i / 64)); peak = Math.max(peak, Math.abs(c[i])); } }
  const n = Math.min(ch[0].length, Math.floor(sr * 0.004));
  for (const c of ch) { const k = LEVEL[SOUNDS[id].cat] / (peak || 1); for (let i = 0; i < c.length; i++) c[i] *= k * (SOUNDS[id].loop ? 1 : Math.min(1, (c.length - 1 - i) / n)); }
  return ch;
}

// ---------- Loop ----------
// Loop bukan rekaman, tetapi pola 1/16 yang dimainkan langsung, jadi selalu pas di tempo berapa pun.
// Drum: x = normal, X = aksen, o = pelan. Nada: angka semitone, + menumpuk nada menjadi akor,
// akhiran o = pelan, ! = aksen, titik = diam, .7 = diam tujuh langkah.
const P = [];
const note = (s) => { const n = s.replace(/[o!]$/, '').split('+').map(Number); return [n.length > 1 ? n : n[0], s.endsWith('o') ? 0.45 : s.endsWith('!') ? 1 : 0.8]; };
const loop = (id, name, cat, ...tracks) => P.push([id, { name, cat, tracks: tracks.map(([sound, text, gain = 1]) => {
  const drums = /^[xXo.\s]+$/.test(text), steps = drums ? [...text.replace(/\s/g, '')] : text.trim().split(/\s+/).flatMap((s) => (/^\.\d+$/.test(s) ? Array(+s.slice(1)).fill('.') : [s]));
  return { sound, gain, mono: !drums, steps: steps.map((s) => (s === '.' ? null : drums ? [0, s === 'X' ? 1 : s === 'x' ? 0.8 : 0.45] : note(s))) };
}) }]);
loop('house-kick', 'House kick', 'Loop drum', ['kick-house', 'X...x...X...x...']);
loop('house-drum', 'House drum', 'Loop drum', ['kick-house', 'X...x...X...x...'], ['clap-lebar', '....x.......x...', 0.7], ['hato', '..x...x...x...x.', 0.45], ['hatc', 'o.o.o.o.o.o.o.oo', 0.35]);
loop('house-top', 'House perkusi', 'Loop drum', ['r-conga', '...x..x....x..x.', 0.6], ['r-shaker', 'oxoxoxoxoxoxoxox', 0.4], ['rim', 'x..x..x...x.x...', 0.35]);
loop('house-bass', 'House bass', 'Loop bass', ['bass-pluck', '. . 0 . . . 0 . . 0 . . 0 . 3 . . . 0 . . . 0 . . -2 . . -2 . 0 .']);
loop('house-stab', 'House stab', 'Loop melodi', ['stab-house', '0 . . 0 . . 0 . . . 0 . . . . . -4 . . -4 . . -4 . . . -2 . . . . .', 0.75]);
loop('house-piano', 'House piano', 'Loop melodi', ['piano-house', '0 . . 0 . . 0 . . 0 . . 0 . 0 . -4 . . -4 . . -4 . . -2 . . -2 . -2 .', 0.75]);
loop('techno-drum', 'Techno drum', 'Loop drum', ['kick-techno', 'X...X...X...X...'], ['hato', '..x...x...x...x.', 0.4], ['hat-tipis', 'oxooxoooxoooxoxo', 0.35], ['clap', '....o.......o...', 0.5]);
loop('techno-rumble', 'Techno rumble', 'Loop bass', ['bass-sub', '. 0 0 0 . 0 0 0 . 0 0 0 . 0 0 0', 0.8]);
loop('techno-acid', 'Techno acid', 'Loop bass', ['bass-acid', '0 . 0 12 . 0 3 . 0 . 10 0 . 0 7 . 0 . 0 12 . 0 3 . 0 5 . 0 12 . -2 .', 0.75]);
loop('techno-stab', 'Techno stab', 'Loop melodi', ['stab-techno', '. . . 0 . . . . . . 0 . . . . . . . . 0 . . . . . 1 . . . . . .', 0.7]);
loop('techno-perc', 'Techno perkusi', 'Loop drum', ['woodblock', '..x..x..x..x..x.', 0.4], ['tomlo', '.......x......x.', 0.55], ['ride', '..o...o...o...o.', 0.3]);
loop('trap-drum', 'Trap drum', 'Loop drum', ['kick-808', 'X.....x...x..... X.....x....x..x.'], ['snare-trap', '........X....... ........X.......', 0.8], ['clap', '........x....... ........x.......', 0.5]);
loop('trap-hat', 'Trap hat', 'Loop drum', ['hat-trap', 'x.x.x.xxx.x.xoxo x.x.xxxxx.x.x.xx', 0.45], ['hato', '..............x. ......x.........', 0.3]);
loop('trap-808', 'Trap 808', 'Loop bass', ['bass-808', '0 . . . . . 0 . . . 3 . . . . . -4 . . . . . -4 . . . . -2 . . -2 .']);
loop('trap-bell', 'Trap bell', 'Loop melodi', ['bell', '0 . . 7 . . 3 . . . 2 . 3 . . . -4 . . 3 . . 0 . . . -2 . 2 . . .', 0.5]);
loop('dnb-drum', 'DnB drum', 'Loop drum', ['kick-dnb', 'X.........x..... X.........x.....'], ['snare-dnb', '....X.......X... ....X..o....X..o', 0.85], ['hatc', 'x.x.x.x.x.x.x.x. x.x.x.x.x.x.x.xx', 0.4], ['ride', 'o...o...o...o... o...o...o...o...', 0.2]);
loop('dnb-break', 'DnB break', 'Loop drum', ['kick-dnb', 'X.x.......xx....', 0.9], ['snare-dnb', '....X..o.o..X..o', 0.75], ['hat-lofi', 'x.xxx.x.x.xxx.x.', 0.4]);
loop('dnb-reese', 'DnB reese', 'Loop bass', ['bass-reese', '0 . . . . . . . . . 0 . . . 3 . -4 . . . . . . . . . -2 . . . . .', 0.9]);
loop('dnb-pad', 'DnB pad', 'Loop melodi', ['pad-hangat', '0 . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . -4 . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .', 0.6]);
loop('regg-drum', 'Reggaeton drum', 'Loop drum', ['kick-empuk', 'X...x...X...x...'], ['snare', '...x..x....x..x.', 0.7], ['hatc', 'x.x.x.x.x.x.x.x.', 0.35], ['tamborin', '....o.......o...', 0.3]);
loop('regg-bass', 'Reggaeton bass', 'Loop bass', ['bass-sub', '0 . . 0 . . 0 . -4 . . -4 . . -4 . -2 . . -2 . . -2 . 3 . . 3 . . 2 .']);
loop('regg-pluck', 'Reggaeton pluck', 'Loop melodi', ['pluck', '0 . . 3 . . 7 . 3 . . -4 . . 0 . -2 . . 2 . . 5 . 3 . . 7 . . 2 .', 0.5]);
loop('koplo-kendang', 'Koplo kendang', 'Loop drum', ['kendang-dut', '....x.......x.x. ....x...x...x.xx'], ['kendang-tak', 'x.x...x.x.x...x. x.x...x.x.x.x...', 0.6], ['kendang-tung', '...x...x...x...x ...x...x..x..x..', 0.6], ['kendang-dang', 'x...............  x...............', 0.7]);
loop('koplo-drum', 'Koplo drum', 'Loop drum', ['kick-empuk', 'X...x...X...x...'], ['snare', '..x...x...x...x.', 0.5], ['tamborin', 'x.x.x.x.x.x.x.x.', 0.35]);
loop('koplo-bass', 'Koplo bass', 'Loop bass', ['bass-koplo', '0 . . . 7 . 0 . . . 0 . 7 . . . -4 . . . 3 . -4 . . . -2 . 5 . -2 .']);
loop('koplo-orgen', 'Koplo orgen', 'Loop melodi', ['orgen', '7 . . 5 3 . 2 . 3 . . . . . . . 3 . . 2 0 . -2 . 0 . . . . . . .', 0.45]);
loop('koplo-suling', 'Koplo suling', 'Loop melodi', ['suling', '0 . 3 . 5 . 7 . . . 10 . 7 . . . 8 . 7 . 5 . 3 . 5 . . . . . . .', 0.5]);
loop('lofi-drum', 'Lo-fi drum', 'Loop drum', ['kick-lofi', 'X......x..x.....'], ['snare-lofi', '....x.......x..o', 0.8], ['hat-lofi', 'x.xox.x.x.xox.xo', 0.4]);
loop('lofi-bass', 'Lo-fi bass', 'Loop bass', ['bass-sub', '0 . . . . . 0 . . . 7 . . . . . -4 . . . . . -4 . . . 3 . -2 . . .', 0.9]);
loop('lofi-rhodes', 'Lo-fi rhodes', 'Loop melodi', ['rhodes', '0 . . . . . . . . . 0 . . . . . . . . . . . . . . . . . . . . .', 0.7], ['rhodes-mayor', '. . . . . . . . . . . . . . . . -4 . . . . . . . . . -2 . . . . .', 0.7]);
loop('lofi-kalimba', 'Lo-fi kalimba', 'Loop melodi', ['kalimba', '. . 7 . . 3 . . 10 . . . 7 . . . . . 8 . . 3 . . 7 . . . 5 . . .', 0.5]);

// Loop dengan rekaman asli
loop('house-organik', 'House organik', 'Loop drum', ['kick-house', 'X...X...X...X...'], ['r-clap', '....x.......x...', 0.7], ['r-shaker', 'oxoxoxoxoxoxoxox', 0.45], ['r-hato', '..x...x...x...x.', 0.4], ['r-conga', '...o..x....o.xo.', 0.55]);
loop('house-grand', 'House grand piano', 'Loop melodi', ['r-piano', '0+3+7! .2 0+3+7 .2 0+3+7 .2 -2+2+5 .2 -2+2+5 .3 -4+0+3! .2 -4+0+3 .2 -4+0+3 .2 -2+2+5 .2 -2+2+7 . -2+2+5o .', 0.8]);
loop('techno-rebana', 'Techno rebana', 'Loop drum', ['r-rebana', 'X..o..x.X..o..xo', 0.7], ['r-darbuka-tek', '..x..x.o..x..xox', 0.4], ['r-shaker', 'xoxoxoxoxoxoxoxo', 0.35]);
loop('afro-drum', 'Afro house drum', 'Loop drum', ['kick-empuk', 'X...X...X...X...'], ['r-crossstick', '...x..x...x..x..', 0.55], ['r-shaker', 'xooxxooxxooxxoox', 0.45], ['r-hato', '..x...x...x...x.', 0.3], ['r-clap', '....o.......o...', 0.5]);
loop('afro-conga', 'Afro conga', 'Loop drum', ['r-tumba', 'x.....x.....x... x.....x...x...x.', 0.7], ['r-conga', '..x.x...x.x...xo ..x.x...x..xx.oo', 0.6], ['r-quinto', '.......x.....x.. .......x.....x.x', 0.5], ['r-agogo-h', 'x..x..x......... x..x..x...x.....', 0.25], ['r-agogo-l', '..........x...x. ..............x.', 0.25]);
loop('afro-bass', 'Afro bass', 'Loop bass', ['bass-log', '0! .5 0 . 3 . 5 . 3 . 0 . 0 .5 0o .2 -2 . -4 . -2 . .', 0.85]);
loop('afro-marimba', 'Afro marimba', 'Loop melodi', ['r-marimba', '0! . 7o . 10 . 7 . 12 . 10o . 7 . 3 . 5! . 7o . 10 . 7 . 12 . 10 . 14 . 12o .', 0.75]);
loop('piano-drum', 'Amapiano drum', 'Loop drum', ['kick-empuk', 'x...x...x...x...', 0.7], ['r-shaker', 'xoxxxoxxxoxxxoxx', 0.5], ['r-crossstick', '...x...x..x....x ...x...x..x..x..', 0.55], ['r-hato', '..............x.', 0.35], ['r-conga', '......o.x....... ......o.x....x.o', 0.45]);
loop('piano-log', 'Amapiano log drum', 'Loop bass', ['bass-log', '.3 0! .2 0 .2 0 0o . 3! . 0 . .3 -4! .2 -4 .2 -2! . . 3 . -2 -2o', 0.95]);
loop('piano-kunci', 'Amapiano kunci', 'Loop melodi', ['r-epiano', '0+3+7+10 .5 0+3+7+10o .3 3+7+10+14 .5 -4+0+3+7 .5 -4+0+3+7o .3 -2+2+5+9 .5', 0.75]);
loop('disko-drum', 'Disko drum', 'Loop drum', ['r-kick', 'X...X...X...X... X...X...X...X.x.'], ['r-snare', '....X.......X... ....X..o....X.oo', 0.85], ['r-hatc', 'x.o.x.o.x.o.x.o.', 0.45], ['r-hato', '..x...x...x...x.', 0.4], ['r-tamborin', 'oxoxoxoxoxoxoxox', 0.25]);
loop('funk-drum', 'Funk drum', 'Loop drum', ['r-kick', 'X.x...x..xX..... X.x....x.xX...x.'], ['r-snare', '....X..o.o..X..o ....X..o.o..X.oo', 0.9], ['r-hatc', 'xoxoxoxoxoxoxox. xoxoxoxoxoxoxoxo', 0.45], ['r-hato', '..............x. ................', 0.4]);
loop('funk-bass', 'Funk bass jari', 'Loop bass', ['bass-jari', '0! . 0o 12 . 10 . 0 .2 3 . 5 . 7 5o 0! . 0o 12 . 10 . 7 . 5 . 3 . -2 . -1o', 0.95]);
loop('disko-bass', 'Disko bass oktaf', 'Loop bass', ['bass-slap', '0 . 12 . 0 . 12 . 0 . 12 . 0 . 12 12o -4 . 8 . -4 . 8 . -2 . 10 . -2 . 10 .', 0.85]);
loop('funk-gitar', 'Funk gitar', 'Loop melodi', ['gitar-funk', '0+3+7o 0+3+7 . 0+3+7! . 0+3+7o 0+3+7 . 0+3+7o 0+3+7 . 2+5+9! . 0+3+7o . 0+3+7', 0.65]);
loop('funk-klavi', 'Funk klavi', 'Loop melodi', ['r-klavi', '0! . 0o 10 . 12 . 0o 3 . 5 . 3o 0 . 10 0! . 0o 10 . 12 . 7o 10 . 7 . 5 3 . 0o', 0.65]);
loop('boom-drum', 'Boom bap drum', 'Loop drum', ['r-kick-padat', 'X......x..X..... X......x.xX...o.'], ['r-snare-besar', '....X.......X... ....X.......X..o', 0.8], ['r-hatc', 'x.x.x.xox.x.x.x.', 0.5]);
loop('boom-piano', 'Boom bap piano', 'Loop melodi', ['r-upright', '0+3+7+10! .6 7o . 10 . 7 .3 5o -4+0+3+7! .7 3o . 7 . 5 . 3 .', 0.75]);
loop('boom-bass', 'Boom bap bass', 'Loop bass', ['bass-jari', '0! .6 0o . . 0 . . 7o -2 . -4! .6 -4o . . -4 . 3o . -2 .', 0.95]);
loop('boom-vibes', 'Boom bap vibraphone', 'Loop melodi', ['r-vibes', '.4 7 .2 10 .3 14 .3 .2 12 .3 10 .2 7 .3 3o .3', 0.65]);
loop('rock-drum', 'Rock drum', 'Loop drum', ['r-kick', 'X......xX....... X......xX.x.....'], ['r-snare', '....X.......X... ....X.......X...', 0.95], ['r-hath', 'X.x.X.x.X.x.X.x.', 0.4]);
loop('rock-isian', 'Rock isian tom', 'Loop drum', ['r-kick', 'X...x...X...x...'], ['r-snare', 'XoxoX...........', 0.85], ['r-tomh', '......xxx.x.....', 0.85], ['r-toml', '............XxXx', 0.95]);
loop('jazz-ride', 'Swing ride', 'Loop drum', ['r-ride', 'x...x..xx...x..x', 0.55], ['r-hatp', '....x.......x...', 0.5], ['r-snare-ghost', '.......o......o. ..o........o....', 0.45], ['r-kick', 'o...o...o...o...', 0.35]);
loop('bossa-drum', 'Bossa nova', 'Loop drum', ['r-kick', 'x..xx..xx..xx..x', 0.55], ['r-crossstick', 'x..x..x...x..x.. ..x..x..x..x..x.', 0.6], ['r-hatc', 'xoxoxoxoxoxoxoxo', 0.35], ['r-cabasa', 'o.xoo.xoo.xoo.xo', 0.3]);
loop('bossa-gitar', 'Bossa gitar', 'Loop melodi', ['gitar-nilon', '0+3+7+10 .2 0+3+7+10o .2 0+3+7+10 .3 0+3+7+10 .2 0+3+7+10o .2 5+8+12+15 .2 5+8+12+15o .2 -5+-1+2+5 .3 -5+-1+2+5 .2 -5+-1+2+5o .2', 0.7]);
loop('latin-conga', 'Latin conga', 'Loop drum', ['r-conga-tutup', 'x.o.....x.o.....', 0.5], ['r-conga', '............x.x. ......x.....x.x.', 0.75], ['r-quinto', '....x........... ....x...........', 0.7], ['r-tumba', '................ ......xx........', 0.7], ['r-cowbell', 'x...x.x.x...x.x.', 0.28], ['r-guiro', 'x.......x.......', 0.3]);
loop('latin-montuno', 'Latin montuno', 'Loop melodi', ['r-piano', '0+12! . 7 3 . 0+12 . 7 . 5+17 . 8 . 0+12 . 8 -5+7! . -1 2 . 5+17 . 2 . 0+12 . 3 . 7 . 3', 0.7]);
loop('cajon-pop', 'Cajon pop', 'Loop drum', ['r-cajon-bass', 'X.....x.x....... X.....x.x.x.....'], ['r-cajon-slap', '....X..o....X..o ....X..o....X.oo', 0.85], ['r-shaker', 'xoxoxoxoxoxoxoxo', 0.35]);
loop('timur-darbuka', 'Darbuka maqsum', 'Loop drum', ['r-darbuka-dum', 'X.......X....... X.......X.......'], ['r-darbuka-tek', '..x...x.....x... ..x...x.....x.xx', 0.75], ['r-darbuka-ka', '...o.o.o.o.o.oo. ...oooo..ooo....', 0.4], ['r-tamborin', '..o...o...o...o.', 0.3]);
loop('timur-kecapi', 'Kecapi timur', 'Loop melodi', ['r-kecapi', '0! . 1 0o 4 . 5 . 7! . 5o 4 . 1 . 0 8! . 7 . 5 4o 5 . 4 . 1 . 0 .3', 0.7]);
loop('garage-drum', 'UK garage drum', 'Loop drum', ['kick-house', 'X.........x..... X......x..x.....'], ['snare-tebal', '....X.......X... ....X.......X..o', 0.75], ['r-hatc', '.ox..ox..ox..oxo', 0.5], ['r-crossstick', '.......x.o...... ..o....x........', 0.5], ['r-hato', '..x.......x.....', 0.3]);
loop('garage-bass', 'UK garage bass', 'Loop bass', ['bass-donk', '0! .2 0 .3 3 . 0 . . -2 . . . 0! .2 0 .2 7 . . 5 . 3 . -2 . .', 0.9]);
loop('garage-organ', 'UK garage organ', 'Loop melodi', ['organ', '0 .2 0o .3 0 .2 -2 .5 -4 .2 -4o .3 -4 .2 -2 .3 -2o .', 0.6]);
loop('jersey-drum', 'Jersey club drum', 'Loop drum', ['kick-dnb', 'X...X...X..X..X.'], ['r-clap', '....x.......x...', 0.6], ['hat-trap', '..x...x...x...x.', 0.4], ['snap', '...x.....x....x.', 0.4]);
loop('hard-drum', 'Hardstyle drum', 'Loop drum', ['kick-keras', 'X...X...X...X... X...X...X...X.x.'], ['r-hato', '..x...x...x...x.', 0.4], ['r-clap', '....x.......x...', 0.5]);
loop('hard-lead', 'Hardstyle lead', 'Loop melodi', ['lead', '0! . 0 . 3 . 7! . . 7 . 5 3 . 2 . -4! . -4 . 0 . 3! . . 3 . 5 2 . -2 .', 0.6]);
loop('funkot-drum', 'Funkot drum', 'Loop drum', ['kick-dnb', 'X...X...X...X...'], ['r-hato', '..x...x...x...x.', 0.4], ['r-tamborin', 'x.xxx.xxx.xxx.xx', 0.35], ['r-cowbell', 'x..x..x.x..x..x. x..x..x.x.x.x.x.', 0.35], ['r-bongo-h', '..xx..x...xx..xo', 0.5]);
loop('funkot-bass', 'Funkot bass', 'Loop bass', ['bass-donk', '. . 0! 0 . . 0! 0 . . 0! 0 . . 3! 3 . . -4! -4 . . -4! -4 . . -2! -2 . . 5! 3', 0.95]);
loop('dangdut-gendang', 'Dangdut gendang', 'Loop drum', ['kendang-dut', '......x.x.....x. ......x.x...x.x.'], ['kendang-dang', 'x............... x...............', 0.8], ['r-bongo-h', '..x.x...x.x.x... ..x.x...x.xxx..x', 0.65], ['r-bongo-l', '...o...x...o...x', 0.55], ['r-tamborin', 'x...x...x...x...', 0.35]);
loop('dangdut-bass', 'Dangdut bass', 'Loop bass', ['bass-jari', '0! .5 0 . 7 .3 5 . 3 . 0! .5 -2 . -4 .3 -2 . 3 .', 0.95]);
loop('dangdut-suling', 'Dangdut suling asli', 'Loop melodi', ['r-recorder', '0 . 3 5 7! .3 8 7 5 . 7 .3 5 . 3 2 0! .3 2 3 2 . 0 .3', 0.6]);
loop('dangdut-gitar', 'Dangdut gitar', 'Loop melodi', ['gitar-bersih', '0 7 12 7 3 7 12 7 0 7 12 7 3 7 15 12 -4 3 8 3 0 3 8 3 -2 5 10 5 2 5 10 5', 0.55]);
loop('synth-drum', 'Synthwave drum', 'Loop drum', ['kick', 'X...X...X...X...'], ['r-snare-besar', '....X.......X...', 0.9], ['hatc', 'x.x.x.x.x.x.x.x.', 0.35], ['r-tomh', '................ ............xx..', 0.7], ['r-toml', '................ ..............xx', 0.8]);
loop('synth-bass', 'Synthwave bass', 'Loop bass', ['bass-synthwave', '0! 0o 0 0o 0! 0o 0 0o 0! 0o 0 0o 0! 0o 0 0o -4! -4o -4 -4o -4! -4o -4 -4o -2! -2o -2 -2o -2! -2o -2 -2o', 0.85]);
loop('synth-arp', 'Synthwave arpeggio', 'Loop melodi', ['pluck', '0 3 7 12 15 12 7 3 0 3 7 12 15 12 7 3 -4 0 3 8 12 8 3 0 -2 2 5 10 14 10 5 2', 0.5]);
loop('ibadah-piano', 'Ibadah piano', 'Loop melodi', ['r-piano', '3+7+10! .7 10o .3 14o .3 -2+2+5! .7 5o .3 10o .3 0+3+7! .7 7o .3 12o .3 -4+0+3! .7 3o .3 7o .3', 0.8]);
loop('ibadah-harpa', 'Ibadah harpa', 'Loop melodi', ['r-harpa', '3 . 7 . 10 . 15 . 10 . 7 . 10 . 7 . -2 . 2 . 5 . 10 . 5 . 2 . 5 . 2 . 0 . 3 . 7 . 12 . 7 . 3 . 7 . 3 . -4 . 0 . 3 . 8 . 3 . 0 . 3 . 0 .', 0.65]);
loop('ibadah-lonceng', 'Ibadah hand chime', 'Loop melodi', ['r-handchime', '3 .7 7 .7 -2 .7 5 .7 0 .7 7 .7 -4 .7 3 .7', 0.6]);
loop('ibadah-drum', 'Ibadah drum lembut', 'Loop drum', ['r-kick', 'x.......x.x..... x.......x.......', 0.75], ['r-crossstick', '....x.......x...', 0.6], ['r-shaker', 'xoxoxoxoxoxoxoxo', 0.3], ['r-ride', 'o...o...o...o...', 0.3]);
loop('ibadah-drum-besar', 'Ibadah drum besar', 'Loop drum', ['r-kick', 'X......xX....... X......xX.x.....'], ['r-snare-besar', '....X.......X... ....X.......X...', 0.85], ['r-toml', 'x..x..x...x..... x..x..x...x.xxxx', 0.6], ['r-hath', 'x...x...x...x...', 0.35]);
loop('ibadah-bass', 'Ibadah bass', 'Loop bass', ['bass-jari', '3! .5 3o .7 3o . -2! .5 -2o .7 -2o . 0! .5 0o .7 0o . -4! .5 -4o .7 -2o .', 0.9]);
loop('sinematik-tabuh', 'Sinematik tabuh', 'Loop drum', ['r-kick-orkestra', 'X.....x.x....... X.....x.x...x.x.'], ['r-timpani', 'x............... ..........x.....', 0.5], ['r-toml', '..x.x...o.x.x.xo', 0.55], ['r-rebana', 'x..x..x..x..x.x.', 0.5]);
loop('lofi-upright', 'Lo-fi piano tegak', 'Loop melodi', ['r-upright', '0+3+7+10 .7 7o . 10o . 12o . 10o . 5+8+12+15 .7 8o . 7o . 5o . 3o .', 0.7]);
// Drum yang banyak bertumpuk di ketukan sama diberi ruang supaya puncaknya tidak pecah.
for (const [id, l] of P) if (/^(disko|funk|boom|rock|synth)-(drum|isian)$|^ibadah-drum-besar$|^sinematik/.test(id)) for (const t of l.tracks) t.gain *= 0.82;
export const LOOPS = Object.fromEntries(P.map(([id, l]) => ['p:' + id, { ...l, steps: Math.max(...l.tracks.map((t) => t.steps.length)) }]));

export const CATS = ['Kick', 'Snare', 'Hat', 'Perkusi', 'Kendang', 'Alat musik', 'Bass', 'Akor', 'Melodi', 'Pad Pro', 'Gaya Roland', 'Gaya Yamaha', 'Gaya Nord', 'Gaya Korg', 'Ibadah', 'Efek', 'Loop drum', 'Loop bass', 'Loop melodi'];
export const soundName = (id) => SOUNDS[id]?.name || LOOPS[id]?.name || String(id || '').replace(/^[uv]:\w+:/, '').replace(/-/g, ' ');
