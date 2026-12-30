// Template siap pakai. Bank A sampai D memakai suara MixGrid sendiri, bank E sampai H mengendalikan Mixdeck.
import { SOUNDS, LOOPS, isPro } from './sounds.js';
import { chordName, defaultProject, pad, emptySeq, BANKS, PADS } from './model.js';

// Urutan kit dari kiri atas ke kanan bawah. Kick selalu di kiri bawah, seperti drum pad pada umumnya.
const KIT = {
  house: 'horn riser-noise impact downlifter  conga bongo cowbell ride  rim shaker tamborin crash  kick-house clap-lebar hatc hato',
  techno: 'zap riser-noise impact downlifter  tomlo tomhi woodblock ride  rim shaker cowbell crash  kick-techno clap hat-tipis hato',
  trap: 'horn siren sub-drop vinyl-stop  scratch blip laser riser  rim snap clap crash  kick-808 snare-trap hat-trap hato',
  dnb: 'horn siren impact laser  tomlo tomhi zap ride  rim shaker snare-tebal crash  kick-dnb snare-dnb hatc hat-lofi',
  reggaeton: 'horn siren riser laser  conga conga-slap bongo cowbell  rim shaker tamborin crash  kick-empuk snare hatc hato',
  koplo: 'horn siren ketipung crash  kendang-pak kendang-tak kendang-tung kendang-dang  kendang-dut tamborin cowbell hato  kick-empuk snare hatc clap',
  lofi: 'scratch vinyl-stop cymbal-balik blip  conga bongo woodblock ride  rim shaker snap crash  kick-lofi snare-lofi hat-lofi hato',
  amapiano: 'horn riser-noise impact downlifter  r-tumba r-conga r-quinto r-agogo-h  r-crossstick r-shaker r-cowbell r-crash  kick-empuk r-clap hatc r-hato',
  funk: 'r-petasan r-vibraslap cymbal-balik scratch  r-toml r-tomh r-cowbell r-ride  r-crossstick r-clap r-tamborin r-crash  r-kick r-snare r-hatc r-hato',
  boombap: 'scratch vinyl-stop horn blip  r-toml r-tomh r-conga r-ride  r-crossstick r-clap r-shaker r-crash  r-kick-padat r-snare-besar r-hatc r-hato',
  garage: 'siren riser laser downlifter  r-conga r-bongo-h r-cowbell ride  r-crossstick snap r-shaker crash  kick-house snare-tebal r-hatc r-hato',
  funkot: 'horn siren laser riser  r-bongo-l r-bongo-h r-agogo-h r-agogo-l  r-cowbell r-shaker r-tamborin r-crash  kick-dnb r-clap hatc r-hato',
  dangdut: 'r-guiro r-triangle ketipung r-crash  r-bongo-l r-bongo-h kendang-tung kendang-tak  kendang-dut kendang-dang r-tamborin r-hato  r-kick r-snare r-hatc r-clap',
  latin: 'r-vibraslap r-guiro r-triangle r-windchime  r-tumba r-conga r-quinto r-conga-tutup  r-bongo-l r-bongo-h r-cowbell r-cabasa  r-kick r-crossstick r-hatc r-ride',
  synthwave: 'laser riser cymbal-balik impact  r-toml r-tomh cowbell ride  rim r-clap tamborin r-crash  kick r-snare-besar hatc hato',
  worship: 'r-swell r-windchime r-timpani-roll r-gong  r-toml r-tomh r-timpani r-ridebell  r-crossstick r-shaker r-tamborin r-crash  r-kick r-snare-besar r-hath r-ride',
};
const FX = 'siren horn laser scratch  riser riser-noise cymbal-balik downlifter  impact sub-drop zap vinyl-stop  crash blip pad-hangat pad-cerah';
const MIN = [0, 2, 3, 5, 7, 8, 10, 12];

const T = {
  house: { name: 'House', about: 'Kick empat ketuk, stab, dan piano', bpm: 124, swing: 0.2, beat: 'house-drum', bass: 'bass-pluck', lead: 'pluck', chord: 'stab-house',
    clips: 'house-drum house-kick house-top techno-perc  house-bass techno-rumble regg-bass techno-acid  house-stab house-piano regg-pluck lofi-kalimba  techno-drum regg-drum techno-stab koplo-drum' },
  techno: { name: 'Techno', about: 'Kick keras, rumble, dan acid', bpm: 134, swing: 0, beat: 'techno-drum', bass: 'bass-acid', lead: 'lead', chord: 'stab-techno',
    clips: 'techno-drum techno-perc house-kick house-top  techno-rumble techno-acid house-bass dnb-reese  techno-stab house-stab trap-bell dnb-pad  house-drum trap-hat dnb-break koplo-drum' },
  trap: { name: 'Trap', about: '808 panjang dan hi-hat rapat', bpm: 142, swing: 0, beat: 'trap-drum', bass: 'bass-808', lead: 'bell', chord: 'rhodes',
    clips: 'trap-drum trap-hat lofi-drum dnb-break  trap-808 dnb-reese techno-rumble lofi-bass  trap-bell lofi-kalimba dnb-pad lofi-rhodes  regg-drum house-top regg-pluck koplo-suling' },
  dnb: { name: 'Drum & Bass', about: 'Break cepat dan bass reese', bpm: 174, swing: 0, beat: 'dnb-drum', bass: 'bass-reese', lead: 'lead', chord: 'pad-hangat',
    clips: 'dnb-drum dnb-break house-top trap-hat  dnb-reese techno-rumble lofi-bass techno-acid  dnb-pad trap-bell lofi-rhodes techno-stab  lofi-drum techno-perc lofi-kalimba koplo-suling' },
  reggaeton: { name: 'Reggaeton', about: 'Dembow dengan perkusi latin', bpm: 95, swing: 0, beat: 'regg-drum', bass: 'bass-sub', lead: 'pluck', chord: 'stab-mayor',
    clips: 'regg-drum house-top koplo-drum techno-perc  regg-bass house-bass koplo-bass lofi-bass  regg-pluck house-piano koplo-orgen lofi-rhodes  house-drum koplo-kendang trap-hat lofi-kalimba' },
  koplo: { name: 'Koplo', about: 'Kendang, bass, orgen, dan suling', bpm: 145, swing: 0.1, beat: 'koplo-kendang', bass: 'bass-koplo', lead: 'suling', chord: 'organ',
    clips: 'koplo-kendang koplo-drum house-kick house-top  koplo-bass house-bass regg-bass techno-rumble  koplo-orgen koplo-suling regg-pluck house-piano  regg-drum house-drum techno-perc lofi-rhodes' },
  lofi: { name: 'Lo-fi', about: 'Santai, rhodes, dan kalimba', bpm: 82, swing: 0.5, beat: 'lofi-drum', bass: 'bass-sub', lead: 'kalimba', chord: 'rhodes',
    clips: 'lofi-drum house-top trap-hat techno-perc  lofi-bass regg-bass house-bass trap-808  lofi-rhodes lofi-kalimba dnb-pad trap-bell  dnb-break regg-drum regg-pluck koplo-suling' },
  amapiano: { name: 'Amapiano', about: 'Log drum, shaker, dan conga asli', bpm: 113, swing: 0.15, beat: 'piano-drum', bass: 'bass-log', lead: 'r-marimba', chord: 'r-epiano',
    clips: 'piano-drum afro-drum afro-conga house-top  piano-log afro-bass house-bass garage-bass  piano-kunci afro-marimba house-grand boom-vibes  latin-conga house-organik lofi-kalimba regg-pluck' },
  funk: { name: 'Funk & Disko', about: 'Drum akustik, bass jari, gitar, dan klavi', bpm: 112, swing: 0.1, beat: 'funk-drum', bass: 'bass-jari', lead: 'r-klavi', chord: 'gitar-funk',
    clips: 'funk-drum disko-drum latin-conga rock-isian  funk-bass disko-bass dangdut-bass boom-bass  funk-gitar funk-klavi house-grand latin-montuno  rock-drum house-organik boom-vibes house-stab' },
  boombap: { name: 'Boom Bap', about: 'Snare ruangan, piano tegak, dan vibraphone', bpm: 90, swing: 0.45, beat: 'boom-drum', bass: 'bass-jari', lead: 'r-vibes', chord: 'r-upright',
    clips: 'boom-drum lofi-drum funk-drum jazz-ride  boom-bass lofi-bass funk-bass regg-bass  boom-piano boom-vibes lofi-upright lofi-rhodes  house-top bossa-drum bossa-gitar lofi-kalimba' },
  garage: { name: 'UK Garage', about: 'Ketukan 2-step, bass donk, dan organ', bpm: 132, swing: 0.4, beat: 'garage-drum', bass: 'bass-donk', lead: 'organ', chord: 'stab-house',
    clips: 'garage-drum jersey-drum house-top house-organik  garage-bass house-bass dnb-reese piano-log  garage-organ house-grand house-stab house-piano  dnb-break disko-drum synth-arp piano-kunci' },
  funkot: { name: 'Funkot', about: 'Cepat, cowbell, dan bass donk', bpm: 178, swing: 0, beat: 'funkot-drum', bass: 'bass-donk', lead: 'lead', chord: 'stab-techno',
    clips: 'funkot-drum hard-drum jersey-drum house-top  funkot-bass techno-acid techno-rumble synth-bass  hard-lead synth-arp koplo-suling house-stab  koplo-kendang dangdut-gendang techno-stab koplo-orgen' },
  dangdut: { name: 'Dangdut', about: 'Gendang, suling, gitar, dan bass jari', bpm: 118, swing: 0.1, beat: 'dangdut-gendang', bass: 'bass-jari', lead: 'r-recorder', chord: 'gitar-bersih',
    clips: 'dangdut-gendang koplo-kendang koplo-drum latin-conga  dangdut-bass koplo-bass funk-bass disko-bass  dangdut-suling dangdut-gitar koplo-orgen koplo-suling  timur-darbuka funkot-drum timur-kecapi bossa-gitar' },
  latin: { name: 'Latin & Akustik', about: 'Conga, bossa, cajon, dan piano montuno', bpm: 104, swing: 0, beat: 'bossa-drum', bass: 'bass-jari', lead: 'r-piano', chord: 'gitar-nilon',
    clips: 'latin-conga bossa-drum cajon-pop timur-darbuka  dangdut-bass boom-bass funk-bass regg-bass  latin-montuno bossa-gitar afro-marimba timur-kecapi  afro-conga jazz-ride boom-vibes lofi-upright' },
  synthwave: { name: 'Synthwave', about: 'Snare besar, bass berdenyut, dan arpeggio', bpm: 104, swing: 0, beat: 'synth-drum', bass: 'bass-synthwave', lead: 'lead', chord: 'pad-hangat',
    clips: 'synth-drum disko-drum rock-drum rock-isian  synth-bass dnb-reese disko-bass techno-acid  synth-arp hard-lead dnb-pad funk-gitar  hard-drum house-kick techno-stab trap-bell' },
  worship: { name: 'Band Ibadah', about: 'Grand piano, harpa, drum lembut sampai besar', bpm: 72, swing: 0, beat: 'ibadah-drum', bass: 'bass-jari', lead: 'r-piano', chord: 'r-handchime',
    clips: 'ibadah-drum ibadah-drum-besar cajon-pop rock-isian  ibadah-bass boom-bass lofi-bass regg-bass  ibadah-piano ibadah-harpa ibadah-lonceng lofi-upright  sinematik-tabuh rock-drum bossa-gitar dnb-pad' },
};
// Pad ibadah: satu bank per warna suara, dua belas nada dasar per bank. Semua di satu grup choke,
// jadi menekan nada lain selalu berpindah halus dan dua nada dasar tidak pernah bertabrakan.
const CHURCH = [['Pad Hangat', 'pro-analog', 'b'], ['Shimmer', 'pro-kaca', 'a'], ['Paduan Suara', 'pro-koor', 'c'], ['Organ Pipa', 'pro-organ-lembut', '#ffc24b']];
// Akor diatonis C mayor atau A minor. "Nada dasar" di menu Pola memindahkan semuanya sekaligus.
const KEYS = [['Analog', 'pro-analog', 'b'], ['String', 'pro-string', '#ffc24b'], ['Koor', 'pro-koor', 'c'], ['Grand Piano', 'r-piano', 'a']];
const BRAND = [['Gaya Roland', 'pro-r-chorus', 'a'], ['Gaya Yamaha', 'pro-y-orkestra', '#b06bff'], ['Gaya Nord', 'pro-n-analog', '#ff4d5e'], ['Gaya Korg', 'pro-k-semesta', '#ff9d2e']];
const PROG = [[0, 'maj'], [-5, 'maj'], [-3, 'min'], [5, 'maj'], [2, 'min'], [4, 'min'], [-2, 'maj'], [4, 'maj'], [0, 'add9'], [-5, 'sus4'], [-3, 'm7'], [5, 'maj7'], [2, 'm7'], [4, 'm7'], [0, 'sus2'], [-5, '7']];
export const TEMPLATES = [
  ...Object.entries(T).map(([id, t]) => ({ id, name: t.name, about: t.about, bpm: t.bpm, bank: 'Suara sendiri + Mixdeck' })),
  { id: 'keyboard', name: 'Keyboard Pro', about: 'Akor penuh dengan pad mewah yang terus bergerak', bpm: 90 },
  { id: 'gaya', name: 'Gaya Keyboard', about: 'Karakter Roland, Yamaha, Nord, dan Korg, satu bank tiap merek', bpm: 90 },
  { id: 'gereja', name: 'Gereja', about: 'Pad panjang di 12 nada dasar, berpindah halus', bpm: 72 },
  { id: 'mixdeck', name: 'Mixdeck penuh', about: 'Semua bank mengendalikan Mixdeck, ditambah satu bank drum', bpm: 0 },
  { id: 'kosong', name: 'Kosong', about: 'Mulai dari pad tanpa suara', bpm: 0 },
];

const list = (s) => s.trim().split(/\s+/);
const LONG = new Set(['Bass', 'Akor', 'Melodi', 'Alat musik']), CHOKE = { 'Loop drum': 2, 'Loop bass': 3, 'Loop melodi': 4 }, CLIP_COLOR = { 'Loop drum': 'a', 'Loop bass': 'b', 'Loop melodi': 'c' };
// Pengaturan pad yang cocok untuk satu suara pustaka.
export function padFor(id) {
  const l = LOOPS[id], s = SOUNDS[id];
  if (isPro(id)) return { name: s?.name ?? '', sound: id, mode: 'toggle', choke: 6, pitch: 0, attack: 0.8, release: 2.5, verb: 0.35, gain: 0.9 };
  if (s?.loop) return { name: s.name, sound: id, mode: 'toggle', choke: 6, pitch: 0, attack: 2, release: 4, verb: 0.3 };
  if (l) return { name: l.name, sound: id, mode: 'toggle', choke: CHOKE[l.cat], color: CLIP_COLOR[l.cat], pitch: 0 };
  return { name: s?.name ?? '', sound: id, mode: s && (LONG.has(s.cat) || ['siren', 'riser', 'riser-noise'].includes(id)) ? 'hold' : 'trigger', choke: /^(r-)?hat/.test(id) && s ? 1 : 0, pitch: 0 };
}

function pattern(loop, kit) {
  const seq = emptySeq(), l = LOOPS['p:' + loop]; seq.bars = Math.max(1, Math.ceil(l.steps / 16));
  for (const t of l.tracks) {
    const i = kit.indexOf(t.sound); if (i < 0) continue;
    seq.tracks['0:' + i] = Array.from({ length: 64 }, (_, n) => { const s = t.steps[n % t.steps.length]; return s ? Math.max(1, Math.round(127 * Math.pow(s[1] * t.gain, 1 / 1.4))) : 0; });
  }
  return seq;
}
const chordPad = (i, sound, color, pitch, chord, more) => pad(i, { ...padFor(sound), color, pitch, chord, name: chordName({ pitch, chord }), ...more });
export const chordBank = (sound, color) => PROG.map(([pitch, chord], i) => chordPad(i, sound, color, pitch, chord));
// keep = set yang sedang dipakai: tema, perangkat, dan volume tidak ikut berubah.
export function template(id, keep) {
  const p = defaultProject();
  if (T[id]) {
    const t = T[id], kit = list(KIT[id]), [hot, loop, stem, kontrol] = p.banks.slice(1, 5);
    const own = [
      { name: 'Drum', ch: 10, pads: kit.map((s, i) => pad(i, padFor(s))) },
      { name: 'Klip', ch: 11, pads: list(t.clips).map((s, i) => pad(i, padFor('p:' + s))) },
      // Tangga nada A minor: dua baris bawah bass, dua baris atas melodi. Nada paling rendah di kiri bawah.
      { name: 'Nada', ch: 12, pads: Array.from({ length: PADS }, (_, i) => { const row = 3 - (i >> 2), n = MIN[(row % 2) * 4 + (i & 3)], low = row < 2; return pad(i, { ...padFor(low ? t.bass : t.lead), name: `${low ? 'Bass' : 'Lead'} ${(row % 2) * 4 + (i & 3) + 1}`, pitch: n, choke: low ? 5 : 0, color: low ? 'b' : 'c', ...(low ? {} : { echo: 0.25, verb: 0.15 }) }); }) },
      { name: 'Efek', ch: 13, pads: list(FX).map((s, i) => pad(i, { ...padFor(i === 14 ? t.chord : s), verb: 0.12 })) },
    ];
    loop.name = 'Loop Deck';
    Object.assign(p, { banks: [...own, hot, loop, stem, kontrol], bpm: t.bpm, seq: { ...pattern(t.beat, kit), swing: t.swing } });
  } else if (id === 'keyboard' || id === 'gaya') {
    p.banks = [...(id === 'gaya' ? BRAND : KEYS).map(([name, sound, color], b) => ({ name, ch: 11 + b, pads: chordBank(sound, color) })), ...p.banks.slice(1, 5)];
    p.banks[5].name = 'Loop Deck'; p.bpm = 90;
  } else if (id === 'gereja') {
    const extra = ['r-lonceng', 'r-windchime', 'r-swell', 'r-timpani-roll'];
    p.banks = [...CHURCH.map(([name, sound, color], b) => ({ name, ch: 11 + b, pads: Array.from({ length: PADS }, (_, i) => (i < 12
      ? chordPad(i, sound, color, i > 6 ? i - 12 : i, '5', { attack: 2, release: 4 }) : pad(i, { ...padFor(extra[i - 12]), verb: 0.35, gain: 0.7 }))) })), ...p.banks.slice(1, 5)];
    p.banks[5].name = 'Loop Deck'; p.bpm = 72;
  } else if (id === 'kosong') p.banks = Array.from({ length: BANKS }, (_, b) => ({ name: `Bank ${b + 1}`, ch: b + 1, pads: Array.from({ length: PADS }, (_, i) => pad(i, { name: `Pad ${i + 1}` })) }));
  if (keep) for (const k of ['theme', 'view', 'sound', 'master', 'curve', 'fixedVel', 'touchVel', 'roles', 'learn', 'follow', 'offset', 'launch']) p[k] = keep[k];
  return p;
}
