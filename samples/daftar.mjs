// Rekaman asli untuk pustaka MixGrid. Kedua sumber berlisensi CC0 1.0 (domain publik):
//   VCSL, Versilian Studios: https://github.com/sgossner/VCSL
//   Virtuosity Drums: https://github.com/sfzinstruments/virtuosity_drums
const V = 'https://raw.githubusercontent.com/sfzinstruments/virtuosity_drums/HEAD/Samples/', C = 'https://raw.githubusercontent.com/sgossner/VCSL/HEAD/';
// Drum: beberapa mikrofon dicampur seperti di studio. mics: { nama: volume }
const drum = (grp, take, mics) => Object.entries(mics).map(([m, vol]) => [`${V}${m}/${grp}/${m}_${take}.flac`, vol]);
const perc = (dir, file) => [[`${V}perc/close/${dir}/${file}_Close.wav`, 1]];
const one = (p) => [[C + p + '.wav', 1]];
const M = 'Membranophones/Struck Membranophones/', I = 'Idiophones/Struck Idiophones/', Z = 'Chordophones/Zithers/';
// Rantai olah: buang gemuruh, bentuk warna, kompres, lalu saturasi halus.
const K = { kickmic: 1, oh: 0.35, room: 0.3 }, S = { snaremic: 1, oh: 0.6, room: 0.35 }, H = { mid: 0.5, oh: 1 }, T = { kickmic: 0.3, mid: 0.9, oh: 0.7, room: 0.3 }, Y = { oh: 1, room: 0.35 };
const kickFx = 'highpass=f=32,equalizer=f=62:t=q:w=1:g=5,equalizer=f=340:t=q:w=1:g=-6,equalizer=f=3600:t=q:w=1:g=5,acompressor=threshold=0.12:ratio=4:attack=8:release=90:makeup=2,asoftclip=type=tanh';
const kickKering = 'highpass=f=36,equalizer=f=75:t=q:w=1:g=6,equalizer=f=420:t=q:w=1:g=-9,equalizer=f=4500:t=q:w=1:g=8,acompressor=threshold=0.08:ratio=6:attack=4:release=60:makeup=3,volume=1.6,asoftclip=type=tanh';
const snareFx = 'highpass=f=95,equalizer=f=200:t=q:w=1:g=3,equalizer=f=520:t=q:w=1.4:g=-4,equalizer=f=5200:t=q:w=0.8:g=5,acompressor=threshold=0.12:ratio=4:attack=6:release=110:makeup=2,asoftclip=type=tanh';
const roomy = 'highpass=f=80,acompressor=threshold=0.05:ratio=10:attack=2:release=180:makeup=5,equalizer=f=180:t=q:w=1:g=3,equalizer=f=4200:t=q:w=1:g=4,volume=1.5,asoftclip=type=tanh';
const hatFx = 'highpass=f=320,equalizer=f=9000:t=q:w=0.8:g=4', cymFx = 'highpass=f=220,equalizer=f=8000:t=q:w=0.8:g=2', tomFx = 'highpass=f=55,equalizer=f=110:t=q:w=1:g=4,equalizer=f=450:t=q:w=1:g=-5,equalizer=f=4000:t=q:w=1:g=4,acompressor=threshold=0.15:ratio=3:attack=10:release=120:makeup=1.8';
const percFx = 'highpass=f=70,equalizer=f=5500:t=q:w=0.8:g=2,acompressor=threshold=0.2:ratio=2.5:attack=8:release=90:makeup=1.4', plain = 'highpass=f=28';
const rr = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1));

// [id, nama, kategori, detik, olahan, zona, geser oktaf nama berkas, jangan ukur nada]. Zona: { s: sumber, v: kekuatan pukulan minimum, n: nada }
export const LIST = [
  ['r-kick', 'Kick akustik', 'Kick', 0.7, kickFx, [{ s: drum('kick', 'kick_snoff_vl2_rr1', K), v: 0 }, { s: drum('kick', 'kick_snoff_vl3_rr1', K), v: 60 }, { s: drum('kick', 'kick_snoff_vl4_rr1', K), v: 98 }, { s: drum('kick', 'kick_snoff_vl4_rr2', K), v: 98 }]],
  ['r-kick-padat', 'Kick padat', 'Kick', 0.45, kickKering, rr(2, (i) => ({ s: drum('kick', `kick_snoff_vl4_rr${i + 2}`, { kickmic: 1, room: 0.12 }), v: 0 }))],
  ['r-kick-orkestra', 'Bass drum orkestra', 'Kick', 2.4, plain, [{ s: one(M + 'Bass Drum 2/bassdrum_hit_mf1'), v: 0 }, { s: one(M + 'Bass Drum 2/bassdrum_hit_ff'), v: 90 }]],
  ['r-snare', 'Snare akustik', 'Snare', 0.7, snareFx, [{ s: drum('snare', 'snare_center_vl10', S), v: 0 }, { s: drum('snare', 'snare_center_vl20', S), v: 55 }, { s: drum('snare', 'snare_center_vl31', S), v: 92 }, { s: drum('snare', 'snare_center_vl33', S), v: 92 }]],
  ['r-snare-besar', 'Snare ruangan', 'Snare', 1, roomy, rr(2, (i) => ({ s: drum('snare', `snare_center_vl${33 + i}`, { snaremic: 0.6, oh: 0.6, room: 1.3 }), v: 0 }))],
  ['r-snare-ghost', 'Snare ghost', 'Snare', 0.4, snareFx, rr(3, (i) => ({ s: drum('snare', `snare_center_vl${4 + i}`, S), v: 0 }))],
  ['r-snare-flam', 'Snare flam', 'Snare', 0.8, snareFx, [{ s: drum('snare', 'snare_flam_vl10', S), v: 0 }]],
  ['r-rimshot', 'Rimshot', 'Snare', 0.6, snareFx, [{ s: drum('snare', 'snare_rimshot_vl10', S), v: 0 }, { s: drum('snare', 'snare_rimshot_vl11', S), v: 0 }]],
  ['r-crossstick', 'Cross stick', 'Snare', 0.4, snareFx, [{ s: drum('snare', 'snare_crossstick_vl8', S), v: 0 }, { s: drum('snare', 'snare_crossstick_vl14', S), v: 80 }]],
  ['r-clap', 'Clap ramai', 'Snare', 0.6, percFx, rr(3, (i) => ({ s: one(I + `Claps/Clap_rr${i}`), v: 0 }))],
  ['r-hatc', 'Hat akustik tutup', 'Hat', 0.35, hatFx, [...rr(2, (i) => ({ s: drum('hh', `hh_closed_vl2_rr${i}`, H), v: 0 })), ...rr(3, (i) => ({ s: drum('hh', `hh_closed_vl4_rr${i}`, H), v: 80 }))]],
  ['r-hath', 'Hat setengah buka', 'Hat', 0.9, hatFx, rr(2, (i) => ({ s: drum('hh', `hh_half_vl3_rr${i}`, H), v: 0 }))],
  ['r-hato', 'Hat akustik buka', 'Hat', 1.5, hatFx, rr(2, (i) => ({ s: drum('hh', `hh_open_vl3_rr${i}`, H), v: 0 }))],
  ['r-hatp', 'Hat pedal', 'Hat', 0.3, hatFx, rr(2, (i) => ({ s: drum('hh', `hh_pedal_vl3_rr${i}`, H), v: 0 }))],
  ['r-ride', 'Ride akustik', 'Hat', 2.6, cymFx, [{ s: drum('ride', 'ride_ride_vl2_rr1', Y), v: 0 }, { s: drum('ride', 'ride_ride_vl3_rr1', Y), v: 85 }, { s: drum('ride', 'ride_ride_vl3_rr2', Y), v: 85 }]],
  ['r-ridebell', 'Ride bell', 'Hat', 2, cymFx, [{ s: drum('ride', 'ride_bell_vl3_rr1', Y), v: 0 }]],
  ['r-crash', 'Crash akustik', 'Hat', 3.6, cymFx, [{ s: drum('crash', 'crash_crash_vl3_rr1', Y), v: 0 }, { s: drum('crash', 'crash_crash_vl3_rr2', Y), v: 0 }]],
  ['r-tomh', 'Tom akustik tinggi', 'Perkusi', 1.2, tomFx, [{ s: drum('htom', 'htom_center_vl10', T), v: 0 }, { s: drum('htom', 'htom_center_vl15', T), v: 85 }]],
  ['r-toml', 'Tom akustik rendah', 'Perkusi', 1.5, tomFx, [{ s: drum('ltom', 'ltom_center_vl10', T), v: 0 }, { s: drum('ltom', 'ltom_center_vl15', T), v: 85 }]],
  ['r-conga', 'Conga asli', 'Perkusi', 0.8, percFx, [{ s: one(M + 'Conga/Conga_HitN_v2_rr1_Sum'), v: 0 }, { s: one(M + 'Conga/Conga_HitN_v3_rr1_Sum'), v: 85 }, { s: one(M + 'Conga/Conga_HitN_v3_rr2_Sum'), v: 85 }]],
  ['r-conga-tutup', 'Conga tutup', 'Perkusi', 0.4, percFx, rr(2, (i) => ({ s: one(M + `Conga/Conga_HitFM_v2_rr${i}_Sum`), v: 0 }))],
  ['r-quinto', 'Quinto', 'Perkusi', 0.7, percFx, rr(2, (i) => ({ s: one(M + `Conga/Quinto_HitN_v3_rr${i}_Sum`), v: 0 }))],
  ['r-tumba', 'Tumba', 'Perkusi', 1, percFx, rr(2, (i) => ({ s: one(M + `Conga/Tumba_HitN_v3_rr${i}_Sum`), v: 0 }))],
  ['r-bongo-h', 'Bongo asli tinggi', 'Perkusi', 0.4, percFx, rr(2, (i) => ({ s: one(M + `Bongos/BongoH_Hit1_v3_rr${i}_Mid`), v: 0 }))],
  ['r-bongo-l', 'Bongo asli rendah', 'Perkusi', 0.5, percFx, rr(2, (i) => ({ s: one(M + `Bongos/BongoL_Hit1_v3_rr${i}_Mid`), v: 0 }))],
  ['r-cajon-bass', 'Cajon bass', 'Perkusi', 0.6, percFx, rr(2, (i) => ({ s: one(I + `Cajon/Cajon_hit1_f_rr${i}`), v: 0 }))],
  ['r-cajon-slap', 'Cajon slap', 'Perkusi', 0.5, percFx, rr(2, (i) => ({ s: one(I + `Cajon/Cajon_hit3_f_rr${i}`), v: 0 }))],
  ['r-darbuka-dum', 'Darbuka dum', 'Perkusi', 0.8, percFx, rr(2, (i) => ({ s: one(M + `Darbuka/Darbuka_1_hit_vl2_rr${i}`), v: 0 }))],
  ['r-darbuka-tek', 'Darbuka tek', 'Perkusi', 0.5, percFx, rr(2, (i) => ({ s: one(M + `Darbuka/Darbuka_3_hit_vl2_rr${i}`), v: 0 }))],
  ['r-darbuka-ka', 'Darbuka ka', 'Perkusi', 0.4, percFx, rr(2, (i) => ({ s: one(M + `Darbuka/Darbuka_5_hit_vl2_rr${i}`), v: 0 }))],
  ['r-rebana', 'Rebana besar', 'Perkusi', 1, percFx, rr(2, (i) => ({ s: one(M + `Frame Drum/HDrumL_Hit_v3_rr${i}_Sum`), v: 0 }))],
  ['r-shaker', 'Shaker asli', 'Perkusi', 0.25, percFx, [...rr(2, (i) => ({ s: one(I + `Shaker, Small/Mid_ShakerHighFaster_Down_rr${i}`), v: 80 })), ...rr(2, (i) => ({ s: one(I + `Shaker, Small/Mid_ShakerHighFaster_Up_rr${i}`), v: 0 }))]],
  ['r-tamborin', 'Tamborin asli', 'Perkusi', 0.4, percFx, [...rr(2, (i) => ({ s: one(I + `Tambourine 1/Tamb1_Shake_rr${i}_Mid`), v: 0 })), { s: one(I + 'Tambourine 1/Tamb1_Hit_v2_rr1_Mid'), v: 95 }]],
  ['r-cabasa', 'Cabasa', 'Perkusi', 0.35, percFx, rr(2, (i) => ({ s: one(I + `Cabasa/Cabasa1_Rub_v2_rr${i}_Mid`), v: 0 }))],
  ['r-guiro', 'Guiro', 'Perkusi', 0.6, percFx, [{ s: one(I + 'Guiro/Guiro_Med_rr1_Mid'), v: 0 }]],
  ['r-cowbell', 'Cowbell asli', 'Perkusi', 0.5, percFx, [{ s: one(I + 'Cowbells/Cowbell1_Normal_v3_rr1_Mid'), v: 0 }]],
  ['r-agogo-h', 'Agogo tinggi', 'Perkusi', 0.7, percFx, [{ s: one(I + 'Agogo Bells/Agogo_High_v3_rr1_Mid'), v: 0 }]],
  ['r-agogo-l', 'Agogo rendah', 'Perkusi', 0.7, percFx, [{ s: one(I + 'Agogo Bells/Agogo_Low_v2_rr1_Mid'), v: 0 }]],
  ['r-triangle', 'Triangle', 'Perkusi', 1.8, percFx, [{ s: one(I + 'Triangles/Legacy/1/triangle1_hit_mp'), v: 0 }]],
  ['r-timpani', 'Timpani', 'Perkusi', 2.6, plain, [{ s: one(M + 'Timpani 1/Hit/Timpani3_Hit_v4_rr1_Sum'), v: 0 }]],
  ['r-timpani-roll', 'Timpani roll', 'Efek', 3.6, plain, [{ s: one(M + 'Timpani 1/Roll/Timpani3_Roll_v5_rr1_Sum'), v: 0 }]],
  ['r-swell', 'Swell simbal asli', 'Efek', 5.4, cymFx, [{ s: one(I + 'Suspended Cymbal 1/susCymb1_cresc_4s'), v: 0 }]],
  ['r-gong', 'Gong', 'Efek', 5, plain, [{ s: one(I + 'Gong 1/gong_f'), v: 0 }]],
  ['r-windchime', 'Wind chime', 'Efek', 4, plain, [{ s: one(I + 'Mark Trees/Legacy/windchimes_desc1'), v: 0 }]],
  ['r-vibraslap', 'Vibraslap', 'Efek', 1.6, percFx, [{ s: one(I + 'Vibraslap/Legacy/vibraslap_rr1'), v: 0 }]],
  ['r-petasan', 'Slapstick', 'Efek', 0.6, percFx, [{ s: one(I + 'Slapstick/slapstick_rr1'), v: 0 }]],
  ['r-sleigh', 'Sleigh bell', 'Efek', 0.8, percFx, [{ s: one(I + 'Sleigh Bells/Sleighbells_Hit_rr1_Mid'), v: 0 }]],
  // Alat musik: beberapa nada direkam terpisah, MixGrid memilih yang terdekat
  ['r-piano', 'Grand piano', 'Alat musik', 3.6, plain, ['C2', 'A#2', 'C3', 'A#3', 'C4', 'A#4', 'C5'].map((n) => ({ s: one(Z + `Grand Piano, Steinway B/Sus/JHPiano_Sus_Close_${n}_vl3_rr1`), v: 0, n }))],
  ['r-upright', 'Piano tegak Yamaha', 'Alat musik', 2.8, plain, ['C1', 'C2', 'C3', 'C4', 'C5'].map((n) => ({ s: one(Z + `Upright Piano, Yamaha/Sustains/Upright1_Sus_${n}_vl2_rr1`), v: 0, n })), 12],
  ['r-epiano', 'Piano FM Yamaha TX81Z', 'Alat musik', 2.6, plain, ['C2', 'G#2', 'E3', 'C4', 'G#4'].map((n) => ({ s: one(`Electrophones/TX81Z/FM Piano/FMPiano_${n}_vl2`), v: 0, n }))],
  ['r-vibes', 'Vibraphone', 'Alat musik', 3, plain, ['C3', 'B3', 'F4', 'C5'].map((n) => ({ s: one(I + `Vibraphone/Soft Mallets/Vibes_soft_${n}_v2_rr1_Main`), v: 0, n })), 12],
  ['r-marimba', 'Marimba', 'Alat musik', 1.2, plain, ['C2', 'B2', 'C4', 'B4'].map((n) => ({ s: one(I + `Marimba/Marimba_hit_Outrigger_${n}_loud_01`), v: 0, n })), 12],
  ['r-glock', 'Glockenspiel', 'Alat musik', 2, plain, ['G4', 'C5', 'G5', 'C6'].map((n) => ({ s: one(I + `Glockenspiel/glock_medium_${n}_01`), v: 0, n })), 12, true],
  ['r-balafon', 'Balafon', 'Alat musik', 0.8, plain, ['F3', 'C4', 'F4', 'C5'].map((n) => ({ s: one(I + `Balafon/Soft Mallet/EthnicXylo_softM_${n}_vl3_rr${n === 'C4' ? 2 : 1}_Mid`), v: 0, n })), 12],
  ['r-kalimba', 'Kalimba asli', 'Alat musik', 1.6, plain, [['B2', 'k8'], ['F#3', 'k10'], ['B3', 'k3'], ['F#4', 'k14']].map(([n, k]) => ({ s: one(`Idiophones/Plucked Idiophones/Kalimba, Kenya/Mbira6_Normal_MainSpirit_${n}_${k}_vl3_rr2`), v: 0, n })), 12],
  ['r-harpa', 'Harpa', 'Alat musik', 2.6, plain, ['C2', 'A#2', 'D3', 'C4', 'A#4'].map((n) => ({ s: one(`Chordophones/Composite Chordophones/Folk Harp/EWHarp_Normal_${n}_v3_RR1`), v: 0, n })), 12],
  ['r-kecapi', 'Kecapi (dan tranh)', 'Alat musik', 2, plain, ['F#2', 'C#3', 'F#3', 'C#4', 'F#4'].map((n) => ({ s: one(Z + `Dan Tranh/Normal/${n}_f_1`), v: 0, n })), 12],
  ['r-strum', 'Strumstick', 'Alat musik', 2, plain, [['D2', 'Str1', 1], ['A2', 'Str2', 1], ['E3', 'Str3', 1], ['A3', 'Str3', 1], ['D4', 'Str3', 1], ['G4', 'Str3', 2]].map(([n, q, k]) => ({ s: one(`Chordophones/Composite Chordophones/Strumstick/Finger/Strumstick_Finger_${q}_Main_${n}_vl2_rr${k}`), v: 0, n })), 12],
  ['r-klavi', 'Klavi Yamaha TX81Z', 'Alat musik', 1.4, plain, ['C2', 'G#2', 'E3', 'C4', 'G#4'].map((n) => ({ s: one(`Electrophones/TX81Z/Clavisynth/Clavisynth_${n}_vl2`), v: 0, n })), 12, true],
  ['r-recorder', 'Recorder', 'Alat musik', 1.8, plain, ['F3', 'A#3', 'D4', 'F#4', 'A#4'].map((n) => ({ s: one(`Aerophones/Edge-blown Aerophones/Baroque Alto Recorder/SusVib/AltRecorder_SusVib_${n}_rr1_Main`), v: 0, n })), 12],
  ['r-sax', 'Tenor sax staccato', 'Alat musik', 0.6, plain, [['A2', 'vl2_rr4'], ['D3', 'vl2_rr5'], ['A#3', 'vl2_rr4'], ['D4', 'vl2_rr2']].map(([n, x]) => ({ s: one(`Aerophones/Reed Aerophones/Tenor Saxophone/Staccato/BrettTenor_Staccato_Main_${n}_${x}`), v: 0, n })), 12],
  ['r-harmonika', 'Harmonika', 'Alat musik', 1.8, plain, ['C4', 'E4', 'G4', 'C5'].map((n) => ({ s: one(`Aerophones/Free Aerophones/Harmonica-Hohner-Special20-C/Sustains/Normal/Hohner-Special20_Normal_${n}`), v: 0, n })), 12],
  ['r-lonceng', 'Lonceng tubular', 'Ibadah', 5, plain, ['C4', 'G4', 'C5'].map((n) => ({ s: one(I + `Tubular Bells 2/TB_hit_${n}_v4_1`), v: 0, n })), 0, true],
  ['r-handchime', 'Hand chime', 'Alat musik', 3, plain, ['C3', 'F#3', 'C4', 'F#4', 'C5'].map((n) => ({ s: one(I + `Hand Chimes/sus_${n}_r01_main`), v: 0, n })), 12],
  // Pad panjang dari rekaman: titik putarnya dibuat MixGrid saat dimuat
  ['pro-organ-pipa', 'Organ pipa asli', 'Ibadah', 5.5, plain, ['C2', 'C3', 'C4'].map((n) => ({ s: one(`Aerophones/Edge-blown Aerophones/Pipe Organ/Loud/Rode_Man3Open_${n}`), v: 0, n }))],
  ['pro-organ-lembut', 'Organ pipa lembut', 'Ibadah', 5.5, plain, ['C2', 'C3'].map((n) => ({ s: one(`Aerophones/Edge-blown Aerophones/Pipe Organ/Quiet/NT5_Man3Quiet_${n}_rr1`), v: 0, n })), 12],
  ['pro-vibes', 'Vibraphone digesek', 'Pad Pro', 5, plain, ['E3', 'D4'].map((n) => ({ s: one(I + `Vibraphone/Bowed/Vibes_bowed_${n}_rr1_Main`), v: 0, n })), 12],
];
