// Model data MixGrid: set, bank, pad, dan tema. Tidak menyentuh DOM atau MIDI.
export const VERSION = 3;
export const BANKS = 8, PADS = 16;
const ROLLS = ['0.0625', '0.125', '0.25', '0.5', '1', '2', '4', '8'];
const LOOPS = ['0.25', '0.5', '1', '2', '4', '8', '16', '32']; // sama dengan urutan pad LOOP di Mixdeck
const JUMPS = [-16, -8, -4, -1, 1, 4, 8, 16];
const frac = (v) => ({ '0.0625': '1/16', '0.125': '1/8', '0.25': '1/4', '0.5': '1/2' })[v] || v;

export const THEMES = {
  mixgrid: { name: 'MixGrid', bg: '#000000', panel: '#0b1416', a: '#00d2ff', b: '#0fa39a', c: '#25e6b8' },
  stage: { name: 'Panggung', bg: '#0a0208', panel: '#1a0a15', a: '#ff3d8b', b: '#c81e5b', c: '#ff8a3c' },
  cobalt: { name: 'Kobalt', bg: '#01030f', panel: '#0a1024', a: '#4f8cff', b: '#2a4fd8', c: '#8fe0ff' },
  ember: { name: 'Bara', bg: '#080200', panel: '#1b0d06', a: '#ff5a36', b: '#c4381a', c: '#ffc24b' },
  mono: { name: 'Kontras tinggi', bg: '#000000', panel: '#161616', a: '#ffffff', b: '#b8b8b8', c: '#ffffff' },
};
export const SWATCHES = [null, 'a', 'b', 'c', '#ff4d5e', '#ff9d2e', '#ffe14d', '#6ee34f', '#4f8cff', '#b06bff', '#ff5fc8', '#f2f5f6'];

// Baris paling bawah adalah nada terendah, seperti MPC dan drum pad pada umumnya.
export const gmNote = (pad) => 36 + (3 - (pad >> 2)) * 4 + (pad & 3);
export const padFromGm = (note) => {
  const i = note - 36;
  return i < 0 || i > 15 ? -1 : (3 - (i >> 2)) * 4 + (i & 3);
};

// Bunyi yang tidak berhenti sendiri: loop dan pad ibadah. Tidak boleh dipasang sebagai "sekali tekan".
export const endless = (id) => /^(p:|ibadah-|pro-|v:)/.test(id || '');
// Susunan akor terbuka seperti di keyboard: nada dasar, kuint, lalu terts di atasnya.
export const CHORDS = { '': [0], 5: [-12, 0, 7, 12], maj: [0, 7, 12, 16], min: [0, 7, 12, 15], add9: [0, 7, 14, 16], maj7: [0, 7, 11, 16], m7: [0, 7, 10, 15], sus2: [0, 7, 12, 14], sus4: [0, 7, 12, 17], 7: [0, 7, 10, 16] };
export const CHORD_NAMES = { '': 'Satu nada', 5: 'Nada dasar dan kuint', maj: 'Mayor', min: 'Minor', add9: 'Add9', maj7: 'Mayor 7', m7: 'Minor 7', sus2: 'Sus2', sus4: 'Sus4', 7: 'Dominan 7' };
const SUFFIX = { 5: '', maj: '', min: 'm', add9: 'add9', maj7: 'maj7', m7: 'm7', sus2: 'sus2', sus4: 'sus4', 7: '7' };
const TONES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const chordName = (d, key = 0) => TONES[(((d.pitch + key) % 12) + 12) % 12] + (SUFFIX[d.chord] ?? '');
export const isChordName = (n) => /^[A-G]#?(m|add9|maj7|m7|sus2|sus4|7)?$/.test(n);
export const emptySeq = () => ({ bars: 1, swing: 0, tracks: {} });
export const pad = (i, over = {}) => ({
  name: '', color: null, type: 'note', num: gmNote(i), ch: null, mode: 'hold',
  sound: null, gain: 1, pitch: 0, choke: 0, pan: 0, filter: 0, echo: 0, verb: 0, attack: 0, release: 0, chord: '', md: null, mx: null, fb: null, ...over,
});

const decks = (make) => Array.from({ length: PADS }, (_, i) => {
  const deck = i < 8 ? 1 : 2;
  return pad(i, { color: deck === 1 ? 'a' : 'c', ...make(`[Channel${deck}]`, i % 8, deck === 1 ? 'A' : 'B', deck) });
});

function drumBank() {
  const kit = [ // urutan tampilan, kiri atas ke kanan bawah
    ['Sirene', 'siren', 'hold'], ['Laser', 'laser'], ['Horn', 'horn'], ['Riser', 'riser', 'hold'],
    ['Tom rendah', 'tomlo'], ['Tom tinggi', 'tomhi'], ['Cowbell', 'cowbell'], ['Crash', 'crash'],
    ['Rim', 'rim'], ['Shaker', 'shaker'], ['Bass', 'bass', 'hold'], ['Chord', 'chord', 'hold'],
    ['Kick', 'kick'], ['Snare', 'snare'], ['Hat tutup', 'hatc'], ['Hat buka', 'hato'],
  ];
  return kit.map(([name, sound, mode = 'trigger'], i) =>
    pad(i, { name, sound, mode, choke: sound === 'hatc' || sound === 'hato' ? 1 : 0 }));
}

// md = id aksi Mixdeck tanpa huruf deck, mx/fb = kontrol Mixxx.
const KONTROL = [
  ['Play', 'play', 'play', 'play_indicator'], ['Cue', 'cue', 'cue_default', 'cue_indicator'], ['Sync', 'sync', 'sync_enabled'], ['Headphone', 'pfl', 'pfl'],
  ['Kill low', 'killLo', 'button_parameter1'], ['Kill mid', 'killMid', 'button_parameter2'], ['Kill high', 'killHi', 'button_parameter3'], ['Quantize', 'quant', 'quantize'],
];
const STEMS = ['Vokal', 'Drum', 'Bass', 'Instrumen', 'Solo vokal', 'Tanpa vokal', 'Solo drum', 'Semua'];
const FX = [['Echo', 'echo'], ['Ping pong', 'ping'], ['Spiral', 'spiral'], ['Reverb', 'reverb'], ['Trans', 'trans'], ['Flanger', 'flanger'], ['Filter', 'filter'], ['Roll', 'roll'], ['Phaser', 'phaser'], ['Crush', 'crush'], ['Beat -', 'bfxBeatDown'], ['Beat +', 'bfxBeatUp']];

function rollBank() {
  return decks((g, i, d) => ({ name: `Roll ${d} ${frac(ROLLS[i])}`, mx: [g, `beatlooproll_${ROLLS[i]}_activate`] }));
}
// Fungsi tambahan yang bisa dipilih di editor walau tidak ada di bank bawaan.
export function extraActions() {
  const list = rollBank().map((p) => ({ name: `Roll: ${p.name}`, mx: p.mx, fb: null, md: null }));
  const more = [['Memory cue', 'mem1'], ['Panggil cue sebelumnya', 'mem2'], ['Panggil cue berikutnya', 'mem3'], ['Reverse', 'reverse'], ['Brake', 'brake'], ['Spin', 'spin'], ['Slip', 'slip'], ['Master tempo', 'masterTempo'], ['Loop in', 'loopIn'], ['Loop out', 'loopOut'], ['Loop setengah', 'loopHalf'], ['Loop dua kali', 'loopDouble'], ['Pelan', 'bendDown'], ['Cepat', 'bendUp'], ['Nada -1', 'key3'], ['Nada asli', 'key4'], ['Nada +1', 'key5'], ['Key sync', 'key8'], ...Array.from({ length: 8 }, (_, i) => [`Hapus cue ${i + 1}`, `hotx${i + 1}`])];
  for (const L of 'AB') for (const [n, id] of more) list.push({ name: `Deck ${L}: ${n}`, md: id + L, mx: null, fb: null });
  return list;
}

export function defaultProject() {
  const banks = [
    { name: 'Drum', ch: 10, pads: drumBank() },
    { name: 'Hot Cue', ch: 2, pads: decks((g, i, d) => ({ name: `Cue ${d}${i + 1}`, md: `hot${i + 1}${d}`, mx: [g, `hotcue_${i + 1}_activate`], fb: [g, `hotcue_${i + 1}_status`] })) },
    { name: 'Loop', ch: 3, pads: decks((g, i, d) => ({ name: `Loop ${d} ${frac(LOOPS[i])}`, md: `loop${i + 1}${d}`, mx: [g, `beatloop_${LOOPS[i]}_toggle`], fb: [g, `beatloop_${LOOPS[i]}_enabled`] })) },
    { name: 'Stem', ch: 4, pads: decks((g, i, d) => ({ name: `${STEMS[i]} ${d}`, md: `stem${i + 1}${d}` })) },
    { name: 'Kontrol', ch: 5, pads: decks((g, i, d) => {
      const [name, md, key, fb] = KONTROL[i];
      const grp = key.startsWith('button_') ? `[EqualizerRack1_${g}_Effect1]` : g;
      return { name: `${name} ${d}`, md: md + d, mx: [grp, key], fb: [grp, fb || key] };
    }) },
    { name: 'Sampler', ch: 6, pads: Array.from({ length: PADS }, (_, i) => pad(i, { name: `Sampler ${i + 1}`, md: i < 8 ? `smp${i + 1}A` : null, mx: [`[Sampler${i + 1}]`, 'cue_gotoandplay'], fb: [`[Sampler${i + 1}]`, 'play_indicator'] })) },
    { name: 'Beatjump', ch: 7, pads: decks((g, i, d) => ({ name: `${JUMPS[i] > 0 ? 'Maju' : 'Mundur'} ${d} ${Math.abs(JUMPS[i])}`, md: `jump${i + 1}${d}`, mx: [g, `beatjump_${Math.abs(JUMPS[i])}_${JUMPS[i] > 0 ? 'forward' : 'backward'}`] })) },
    { name: 'Efek', ch: 8, pads: Array.from({ length: PADS }, (_, i) => pad(i, i < 12 ? { name: FX[i][0], md: FX[i][1].startsWith('bfx') ? FX[i][1] : `bfx_${FX[i][1]}` } : i === 12 ? { name: 'Efek nyala', md: 'bfxOn' } : { name: `Pad ${i + 1}` })) },
  ];
  return {
    v: VERSION, theme: 'mixgrid', view: 4, sound: true, master: 0.8,
    curve: 'linear', fixedVel: 110, touchVel: 'fixed', roles: {}, learn: {},
    // launch = batas peluncuran loop dalam ketukan (0 langsung, 1 ketuk, 4 satu bar). key = geser nada dari A.
    bpm: 120, key: 0, launch: 4, follow: true, offset: 0, seq: emptySeq(), banks,
  };
}

const num = (v, lo, hi, d) => (Number.isFinite(+v) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, +v)) : d);
const int = (v, lo, hi, d) => Math.round(num(v, lo, hi, d));
const one = (v, list, d) => (list.includes(v) ? v : d);
const pair = (v) => (Array.isArray(v) && v.length === 2 && v.every((s) => typeof s === 'string' && s.length < 80) ? v : null);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

// Set versi 1 belum mengenal Mixdeck: fungsinya diturunkan dari kontrol Mixxx yang setara.
let byMx;
function mdOf(p, v) {
  if (typeof p.md === 'string' && /^[a-zA-Z_]{2,16}\d{0,2}[AB]?$/.test(p.md)) return p.md;
  if (v >= 2 || !Array.isArray(p.mx)) return null;
  byMx ||= new Map(defaultProject().banks.flatMap((b) => b.pads).filter((d) => d.mx && d.md).map((d) => [d.mx.join('|'), d.md]));
  return byMx.get(p.mx.join('|')) ?? null;
}

function seqOf(raw) {
  const r = obj(raw), s = { bars: one(r.bars, [1, 2, 4], 1), swing: num(r.swing, 0, 1, 0), tracks: {} };
  for (const [k, row] of Object.entries(obj(r.tracks)).slice(0, BANKS * PADS))
    if (/^[0-7]:(\d|1[0-5])$/.test(k) && Array.isArray(row)) s.tracks[k] = Array.from({ length: 64 }, (_, i) => int(row[i], 0, 127, 0));
  return s;
}

// Setiap set dari luar (file, penyimpanan, jaringan) lewat sini sebelum dipakai.
export function sanitize(raw) {
  const d = defaultProject(), r = obj(raw);
  if (!Array.isArray(r.banks)) return d;
  const learn = {}, roles = {};
  for (const [port, map] of Object.entries(obj(r.learn)).slice(0, 64)) {
    learn[port] = {};
    for (const [k, v] of Object.entries(obj(map)).slice(0, 256))
      if (/^\d{3}:\d{1,3}$/.test(k) && Number.isInteger(v) && v >= 0 && v < 72) learn[port][k] = v;
  }
  for (const [k, v] of Object.entries(obj(r.roles)).slice(0, 128))
    if (['controller', 'feedback', 'app', 'led', 'off'].includes(v)) roles[k] = v;
  return {
    v: VERSION,
    theme: one(r.theme, Object.keys(THEMES), d.theme), view: one(r.view, [4, 8], 4), sound: r.sound !== false,
    master: num(r.master, 0, 1, d.master), curve: one(r.curve, ['linear', 'soft', 'hard', 'fixed'], 'linear'),
    fixedVel: int(r.fixedVel, 1, 127, 110), touchVel: one(r.touchVel, ['fixed', 'position'], 'fixed'), roles, learn,
    bpm: num(r.bpm, 40, 240, 120), key: int(r.key, -5, 6, 0), launch: one(r.launch, [0, 1, 4], 4), follow: r.follow !== false, offset: int(r.offset, -200, 200, 0), seq: seqOf(r.seq),
    banks: d.banks.map((db, b) => {
      const rb = obj(r.banks[b]);
      return {
        name: String(rb.name ?? db.name).slice(0, 24), ch: int(rb.ch, 1, 16, db.ch),
        pads: db.pads.map((dp, i) => {
          const p = Array.isArray(rb.pads) ? obj(rb.pads[i]) : null;
          if (!p) return dp;
          return {
            name: String(p.name ?? '').slice(0, 24),
            color: ['a', 'b', 'c'].includes(p.color) || /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : null,
            type: one(p.type, ['note', 'cc', 'pc', 'none'], 'note'), num: int(p.num, 0, 127, dp.num),
            ch: p.ch == null ? null : int(p.ch, 1, 16, null), mode: one(p.mode, endless(p.sound) ? ['hold', 'toggle'] : ['hold', 'toggle', 'trigger'], endless(p.sound) ? 'toggle' : 'hold'),
            sound: typeof p.sound === 'string' && /^[\w:-]{1,60}$/.test(p.sound) ? p.sound : null,
            gain: num(p.gain, 0, 1.5, 1), pitch: int(p.pitch, -24, 24, 0), choke: int(p.choke, 0, 8, 0),
            pan: num(p.pan, -1, 1, 0), filter: num(p.filter, -1, 1, 0), echo: num(p.echo, 0, 1, 0), verb: num(p.verb, 0, 1, 0), attack: num(p.attack, 0, 8, 0), release: num(p.release, 0, 8, 0), chord: one(p.chord, Object.keys(CHORDS), ''),
            md: mdOf(p, r.v), mx: pair(p.mx), fb: pair(p.fb),
          };
        }),
      };
    }),
  };
}

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (p, q, t) => p.map((v, i) => Math.round(v + (q[i] - v) * t));
// Tanpa warna khusus, pad mengikuti gradasi logo: kiri atas ke kanan bawah.
export function padColor(project, padDef, i) {
  const t = THEMES[project.theme] || THEMES.mixgrid;
  if (padDef.color) return hex(t[padDef.color] || padDef.color);
  const k = ((i >> 2) + (i & 3)) / 6;
  return k < 0.5 ? mix(hex(t.a), hex(t.b), k * 2) : mix(hex(t.b), hex(t.c), k * 2 - 1);
}
