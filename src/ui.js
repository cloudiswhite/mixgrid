import { THEMES, SWATCHES, BANKS, defaultProject, sanitize, padColor, extraActions } from './model.js';
import { Engine } from './engine.js';
import { Audio, SOUNDS, samples } from './audio.js';
import { Midi, webMidi, desktopMidi, androidMidi } from './midi.js';
import { RemoteEngine, hostRemote } from './remote.js';
import { locate, profileFor, GENERIC } from './devices.js';
import { Mixdeck, codeOf } from './mixdeck.js';
import { mixxxMapping } from './mixxx.js';
import qrcode from 'qrcode-generator';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const LET = 'ABCDEFGH', KEYS = '1234QWERASDFZXCV';
const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const noteName = (n) => NOTES[n % 12] + (Math.floor(n / 12) - 2);
const ms = (v) => (v < 0.1 ? '<0,1' : v.toFixed(1).replace('.', ',')) + ' ms';
const native = window.mixgridNative, bridge = window.MixGridAndroid;
const isRemote = location.protocol === 'http:' && new URLSearchParams(location.search).has('k');
const embedded = window.top !== window.self;

let project = load(), mode = 'main', sel = 0, undo = [], clip = null, padEls = new Map(), midiStatus = '', linkOk = false, linkCode = 0;
let host = null, remoteUrls = null, guide = 'mixdeck', downloads = null, mon = [], learnState = null;

function load() {
  if (isRemote) return defaultProject();
  try { return sanitize(JSON.parse(localStorage.getItem('mixgrid') || 'null')); } catch { return defaultProject(); }
}
let saveT;
function save() { if (isRemote) return; clearTimeout(saveT); saveT = setTimeout(saveNow, 250); }
function saveNow() { try { localStorage.setItem('mixgrid', JSON.stringify(project)); } catch {} }
let toastT;
function toast(t) { $('toast').textContent = t; $('toast').className = 'show'; clearTimeout(toastT); toastT = setTimeout(() => ($('toast').className = ''), 2800); }

const audio = new Audio(), midi = new Midi();
audio.setLevel(project.master);
if (!isRemote) audio.warm();
const deck = isRemote ? null : new Mixdeck({
  onstate() { engine.deckState(deck.lit); const s = JSON.stringify([deck.decks, deck.smp]); if (s !== deckSig) { deckSig = s; if (mode === 'link') drawDeck(); if (engine.bank === 5 || project.view === 8) drawGrid(); } },
  onlink() { drawChip(); if (mode === 'link') drawDeck(); },
});
let deckSig = '';
const engine = isRemote ? new RemoteEngine(`ws://${location.host}/ws${location.search}`, {}) : new Engine({ midi, audio, project, deck });
Object.assign(engine.on, {
  paint(k, on) { padEls.get(k)?.classList.toggle('lit', on); host?.paint(k, on); },
  repaint() { for (const [k, el] of padEls) el.classList.toggle('lit', engine.lit(k)); host?.repaint(); },
  bank() { drawBanks(); drawGrid(); if (mode === 'edit') drawPanel(); },
  ports() { drawChip(); if (mode === 'link') drawPanel(); },
  project(p) { project = sanitize(p); drawAll(); },
  link(on, code) { linkOk = on; linkCode = code; drawChip(); },
  stats: drawLat,
  monitor(dir, name, bytes) {
    mon.unshift(`${dir === 'in' ? 'masuk ' : 'keluar'} ${describe(bytes)}  ${name}`); mon.length = Math.min(mon.length, 9);
    if (mode === 'link' && !monT) monT = requestAnimationFrame(() => { monT = 0; if ($('mon')) $('mon').textContent = mon.join('\n'); });
  },
});
let monT = 0;
function describe(b) {
  const ch = String((b[0] & 15) + 1).padStart(2), t = { 8: 'Note off', 9: b[2] ? 'Note on ' : 'Note off', 10: 'Tekanan ', 11: 'CC      ', 12: 'Program ' }[b[0] >> 4] || 'Lainnya ';
  return `${t} kanal ${ch}  ${String(b[1] ?? '').padStart(3)} ${String(b[2] ?? '').padStart(3)}`;
}

function commit(fn, { panel = true, record = true } = {}) {
  if (record) { undo.push(JSON.stringify(project)); if (undo.length > 60) undo.shift(); }
  fn(project);
  engine.reindex(); engine.refreshLeds(); save(); host?.project();
  drawBanks(); drawGrid(); if (panel) drawPanel();
}
function replace(p) { project = p; engine.setProject(p); audio.setLevel(p.master); save(); host?.project(); drawAll(); }

// ---------- Tampilan ----------
const ICON = {
  main: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>',
  link: '<path d="M9 7H7a5 5 0 0 0 0 10h2M15 7h2a5 5 0 0 1 0 10h-2M8 12h8"/>',
  look: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
};
const MODES = isRemote ? [] : [['main', 'Main'], ['edit', 'Edit'], ['link', 'Koneksi'], ['look', 'Setelan']];
function drawNav() {
  $('nav').innerHTML = MODES.map(([m, n]) => `<button data-mode="${m}" aria-current="${m === mode}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[m]}</svg>${n}</button>`).join('');
  $('nav').hidden = !MODES.length;
}
function setMode(m) { mode = m; $('app').dataset.mode = m; drawNav(); drawGrid(); drawPanel(); $('panel').scrollTop = 0; }

function drawBanks() {
  const wide = project.view === 8;
  $('banks').innerHTML = project.banks.map((b, i) =>
    `<button role="tab" data-bank="${i}" aria-selected="${i === engine.bank}" class="${wide && (i & 4) === (engine.bank & 4) ? 'near' : ''}" title="${esc(b.name)}">${LET[i]}<span>${esc(b.name)}</span></button>`).join('');
}
function drawGrid() {
  const size = project.view === 8 ? 64 : 16, g = $('grid');
  g.className = size === 64 ? 'g8' : '';
  padEls.clear();
  g.innerHTML = Array.from({ length: size }, (_, s) => {
    const [b, p] = locate(s, size, engine.bank), d = project.banks[b].pads[p], k = `${b}:${p}`;
    const cls = ['pad', d.type === 'none' && !d.sound && 'empty', engine.lit(k) && 'lit', mode === 'edit' && b === engine.bank && p === sel && 'sel'].filter(Boolean).join(' ');
    const sub = d.type === 'note' ? noteName(d.num) : d.type === 'cc' ? `CC ${d.num}` : d.type === 'pc' ? `Prog ${d.num}` : 'Suara';
    return `<div class="${cls}" data-k="${k}" data-slot="${s}" style="--p:rgb(${padColor(project, d, p)})"><b>${esc(deckName(d))}</b><small>${sub}</small></div>`;
  }).join('');
  for (const el of g.children) padEls.set(el.dataset.k, el);
}
// Nama sampel di Mixdeck dipakai selama tersambung, kecuali pad sudah diberi nama sendiri.
function deckName(d) {
  const m = deck?.linked && /^smp([1-8])/.exec(d.md || '');
  return m && /^Sampler \d+$/.test(d.name) ? deck.smp[m[1] - 1] || d.name : d.name;
}
function drawChip() {
  const c = $('chip');
  if (isRemote) {
    c.className = linkOk ? 'on' : 'bad';
    $('chipText').textContent = linkOk ? 'Terhubung' : linkCode === 4001 ? 'Pindai ulang QR' : 'Mencari komputer';
    return;
  }
  const ins = [...engine.byId.values()].filter((x) => x.role === 'controller' && x.port.dir === 'in').length, outs = engine.outs.length;
  if (deck.linked || deck.code) {
    c.className = deck.linked ? 'on' : 'bad';
    $('chipText').textContent = deck.linked ? 'Mixdeck' : 'Mencari Mixdeck';
    return;
  }
  c.className = ins || outs ? 'on' : '';
  const short = innerWidth < 760;
  $('chipText').textContent = ins || outs ? (short ? `${ins} pad, ${outs} app` : `${ins} controller, ${outs} aplikasi`) : short ? 'Hubungkan' : 'Hubungkan Mixdeck';
}
function drawLat() {
  const l = engine.latency();
  $('lat').textContent = l ? ms(l.median) : '';
  if ($('stat')) $('stat').innerHTML = statText();
}
function statText() {
  const l = engine.latency(), a = audio.latency();
  return `Proses di MixGrid: <strong>${l ? `${ms(l.median)} (tengah), ${ms(l.p95)} (p95)` : 'tekan pad untuk mengukur'}</strong>. Keluaran suara perangkat: <strong>${a ? ms(a) : 'belum aktif'}</strong>.${deck.linked && deck.latency() !== null ? ` Sampai ke Mixdeck: <strong>${ms(deck.latency())}</strong>.` : ''} Jeda USB, Bluetooth, dan aplikasi tujuan tidak termasuk.`;
}
function drawTheme() {
  const t = THEMES[project.theme], s = document.documentElement.style;
  for (const k of ['bg', 'panel', 'a', 'b', 'c']) s.setProperty('--' + k, t[k]);
}
function drawAll() { drawTheme(); drawNav(); drawBanks(); drawGrid(); drawChip(); drawPanel(); }

const seg = (id, val, opts) => `<div class="seg" data-seg="${id}">${opts.map(([v, n]) => `<button data-v="${v}" aria-pressed="${String(v) === String(val)}">${n}</button>`).join('')}</div>`;
const opt = (v, n, cur) => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}>${esc(n)}</option>`;

function drawPanel() {
  const el = $('panel'), y = el.scrollTop;
  if (mode === 'main') { el.innerHTML = ''; return; }
  el.innerHTML = mode === 'edit' ? editPanel() : mode === 'link' ? linkPanel() : lookPanel();
  el.scrollTop = y;
}

const actKey = (d) => (d.md || d.mx ? `${d.md || ''}~${d.mx?.join('|') || ''}` : '');
const ACTIONS = new Map();
for (const b of defaultProject().banks) for (const p of b.pads) if (p.mx || p.md) ACTIONS.set(actKey(p), { name: `${b.name}: ${p.name}`, md: p.md, mx: p.mx, fb: p.fb });
for (const a of extraActions()) ACTIONS.set(actKey(a), a);

function editPanel() {
  const bank = project.banks[engine.bank], d = bank.pads[sel];
  const users = [...samples.mem.keys()], sw = SWATCHES.map((c) => {
    const col = c === null ? `linear-gradient(145deg,var(--a),var(--b),var(--c))` : c.length === 1 ? `var(--${c})` : c;
    return `<button data-color="${c ?? ''}" aria-pressed="${c === d.color}" aria-label="${c ?? 'Ikuti tema'}" style="background:${col}"></button>`;
  }).join('');
  return `<h2>Pad ${sel + 1}, bank ${LET[engine.bank]}</h2>
  <div class="row"><label class="f">Nama pad<input id="eName" maxlength="24" value="${esc(d.name)}"></label>
  <label class="f">Nama bank<input id="eBank" maxlength="24" value="${esc(bank.name)}"></label></div>
  <div class="sw">${sw}</div>
  ${seg('mode', d.mode, [['hold', 'Tahan'], ['toggle', 'Nyala/mati'], ['trigger', 'Sekali tekan']])}
  <h2>Suara</h2>
  <div class="row"><label class="f">Suara pad<select id="eSound">${opt('', 'Tanpa suara', d.sound ?? '')}${Object.entries(SOUNDS).map(([id, [n]]) => opt(id, n, d.sound)).join('')}${users.map((id) => opt(id, id.replace(/^u:\w+:/, ''), d.sound)).join('')}</select></label>
  <label class="f">Grup choke<select id="eChoke">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => opt(n, n || 'Tidak ada', d.choke)).join('')}</select></label>
  <label class="f">Volume pad<input type="range" id="eGain" min="0" max="1.5" step="0.01" value="${d.gain}"></label>
  <label class="f">Nada ${d.pitch > 0 ? '+' : ''}${d.pitch}<input type="range" id="ePitch" min="-24" max="24" value="${d.pitch}"></label></div>
  <div class="btns"><button class="btn" data-do="sample">Muat file suara</button></div>
  <h2>Pesan MIDI</h2>
  <div class="row"><label class="f">Jenis<select id="eType">${[['note', 'Note'], ['cc', 'Control Change'], ['pc', 'Program Change'], ['none', 'Tidak ada']].map(([v, n]) => opt(v, n, d.type)).join('')}</select></label>
  <label class="f">${d.type === 'note' ? `Nomor (${noteName(d.num)})` : 'Nomor'}<input id="eNum" type="number" inputmode="numeric" min="0" max="127" value="${d.num}"></label>
  <label class="f">Kanal<select id="eCh">${opt('', `Ikut bank (${bank.ch})`, d.ch ?? '')}${Array.from({ length: 16 }, (_, i) => opt(i + 1, i + 1, d.ch)).join('')}</select></label></div>
  <label class="f" style="margin-bottom:14px">Fungsi di Mixdeck dan Mixxx<select id="eMx">${opt('', 'Tidak ada', actKey(d))}${[...ACTIONS].map(([k, a]) => opt(k, a.name, actKey(d))).join('')}</select></label>
  <div class="btns"><button class="btn" data-do="undo"${undo.length ? '' : ' disabled'}>Urungkan</button><button class="btn" data-do="copy">Salin pad</button><button class="btn" data-do="paste"${clip ? '' : ' disabled'}>Tempel</button><button class="btn" data-do="resetbank">Kembalikan bank</button></div>`;
}

const ROLE = { controller: 'Controller', feedback: 'Status aplikasi', app: 'Kirim ke sini', led: 'Lampu pad', off: 'Mati' };
const GUIDE = {
  mixdeck: ['Mixdeck', []],
  mixxx: ['Mixxx', ['Pasang mapping MixGrid dengan tombol di bawah.', 'Buka Mixxx, lalu <strong>Preferences, Controllers</strong>.', 'Pilih port <strong>__PORT__</strong>, centang <strong>Enabled</strong>, lalu pilih mapping <strong>MixGrid</strong>.', 'Matikan controller pad kamu di daftar Mixxx, supaya tidak terpicu dua kali.', 'Tekan bank B sampai G. Pad ikut menyala sesuai status deck.']],
  rekordbox: ['rekordbox', ['Buka mode Performance, lalu jendela <strong>MIDI</strong>.', 'Pilih perangkat <strong>__PORT__</strong>.', 'Tambahkan fungsi, tekan <strong>Learn</strong>, lalu tekan pad di MixGrid.', 'Ketersediaan MIDI Learn mengikuti paket rekordbox kamu.']],
  serato: ['Serato DJ Pro', ['Buka <strong>Setup, MIDI</strong>, lalu izinkan perangkat MIDI.', 'Aktifkan <strong>MIDI</strong> di bagian atas layar.', 'Klik tombol di Serato, lalu tekan pad di MixGrid.']],
  traktor: ['Traktor Pro', ['Buka <strong>Preferences, Controller Manager</strong>.', 'Pilih <strong>Add, Generic MIDI</strong>, lalu In-Port dan Out-Port <strong>__PORT__</strong>.', 'Tambahkan fungsi lewat <strong>Add In</strong>, tekan <strong>Learn</strong>, lalu tekan pad.']],
  vdj: ['VirtualDJ', ['Buka <strong>Settings, Controllers</strong>.', 'Pilih <strong>__PORT__</strong>, lalu tekan pad di MixGrid.', 'Isi aksinya, misalnya <code>hot_cue 1</code>.']],
  ableton: ['Ableton Live', ['Buka <strong>Settings, Link/Tempo/MIDI</strong>.', 'Nyalakan <strong>Track</strong> dan <strong>Remote</strong> untuk input <strong>__PORT__</strong>.', 'Bank A langsung cocok dengan Drum Rack. Untuk tombol lain, pakai mode MIDI Map.']],
  other: ['Aplikasi lain', ['Pilih <strong>__PORT__</strong> sebagai input MIDI di aplikasi tujuan.', 'Pakai fitur MIDI Learn di aplikasi itu, lalu tekan pad di MixGrid.']],
};
function outPortName() {
  const out = engine.outs[0] && engine.byId.get(engine.outs[0])?.port.name;
  return native?.virtual ? 'MixGrid' : out || (native?.platform === 'win32' ? 'loopMIDI Port' : 'port MIDI yang kamu pilih');
}
function noPorts() {
  if (bridge) return 'Colokkan controller lewat kabel USB OTG. Aplikasi lain di perangkat ini bisa memilih <strong>MixGrid</strong> sebagai input MIDI.';
  if (native) return 'Colokkan controller lewat USB. MixGrid langsung mengenalinya.';
  if (/iPhone|iPad|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) return 'Browser di iPhone dan iPad tidak bisa membaca controller MIDI. Pad di layar tetap bisa mengendalikan Mixdeck.';
  if (embedded) return 'Ini versi coba: pad, suara, dan editor berfungsi, tetapi halaman ini tidak punya akses MIDI. Pasang aplikasinya untuk menghubungkan controller.';
  if (midiStatus === 'denied') return 'Izin MIDI ditolak. Izinkan MIDI untuk halaman ini di setelan browser, lalu muat ulang.';
  if (midiStatus === 'unsupported') return 'Browser ini tidak mendukung MIDI. Pakai Chrome atau Edge, atau pasang aplikasinya.';
  return 'Colokkan controller lewat USB. MixGrid langsung mengenalinya.';
}
function linkPanel() {
  const list = [...engine.byId.values()].filter((x) => !x.port.id.startsWith('v:'));
  const ports = list.map((x) => {
    const roles = x.port.dir === 'in' ? ['controller', 'feedback', 'off'] : ['app', 'led', 'off'];
    const info = x.role !== 'controller' ? (x.port.dir === 'in' ? 'Masuk' : 'Keluar') : x.learn ? 'Pad hasil Ajari pad' : x.profile.name;
    return `<div class="port"><div><b>${esc(x.port.name)}</b><small>${esc(info)}</small></div>
      <select data-role="${esc(`${x.port.dir}:${x.port.name}`)}" aria-label="Fungsi ${esc(x.port.name)}">${roles.map((r) => opt(r, ROLE[r], x.role)).join('')}</select>
      ${x.role === 'controller' ? `<button class="btn" data-learn="${esc(x.port.id)}">${x.learn ? 'Ajari ulang pad' : 'Ajari pad'}</button>` : ''}</div>`;
  }).join('');
  const win = native?.platform === 'win32' && !engine.outs.length;
  const [, steps] = GUIDE[guide];
  return `<div id="deck">${deckPanel()}</div>
  <h2>Controller dan port</h2>${ports || ''}
  ${list.length ? '' : `<p>${noPorts()}</p>`}
  ${list.some((x) => x.role === 'controller' && !x.learn && x.profile === GENERIC) ? '<p style="margin-top:12px">Pad tidak cocok posisinya? Tekan <strong>Ajari pad</strong>, lalu tekan pad satu per satu. Cara ini berlaku untuk semua controller yang mengirim MIDI.</p>' : ''}
  <h2>Aplikasi DJ lain</h2>
  <label class="f" style="margin-bottom:12px">Aplikasi tujuan<select id="guide">${Object.entries(GUIDE).slice(1).map(([k, [n]]) => opt(k, n, guide)).join('')}</select></label>
  ${win ? '<p>Windows butuh satu port penghubung. Pasang <a href="https://www.tobias-erichsen.de/software/loopmidi.html" target="_blank" rel="noopener">loopMIDI</a>, buat satu port, lalu port itu otomatis muncul di sini.</p>' : ''}
  <ol>${steps.map((s) => `<li>${s.replace('__PORT__', () => esc(outPortName()))}</li>`).join('')}</ol>
  ${guide === 'mixxx' ? `<div class="btns">${native ? '<button class="btn go" data-do="mixxx-install">Pasang mapping Mixxx</button>' : ''}${canSave() ? '<button class="btn" data-do="mixxx-save">Simpan file mapping</button>' : ''}</div>` : ''}
  ${native ? remotePanel() : ''}
  <h2>Latensi dan monitor</h2><p id="stat">${statText()}</p><div id="mon">${esc(mon.join('\n') || 'Belum ada pesan MIDI.')}</div>`;
}
const deckUrl = () => (/^https?:$/.test(location.protocol) && /\/mixgrid\/(index\.html)?$/.test(location.pathname) ? new URL('../mixdeck/', location.href.split(/[?#]/)[0]).href : 'https://cloudiswhite.github.io/mixdeck/');
function deckPanel() {
  const ok = deck.linked, here = deckUrl();
  const same = here.startsWith(location.origin + '/');
  const list = ok ? deck.decks.map((d, i) => `<div class="port"><div><b>Deck ${i + 1}: ${esc(d.title || 'belum ada lagu')}</b><small>${d.bpm ? `${String(d.bpm).replace('.', ',')} BPM, ` : ''}${d.playing ? 'diputar' : 'berhenti'}</small></div></div>`).join('') : '';
  if (embedded) return '<h2>Mixdeck</h2><p>Halaman coba ini tidak bisa tersambung ke Mixdeck. Buka MixGrid dari menu MixGrid di Mixdeck.</p>';
  return `<h2>Mixdeck</h2>${ok ? `<p><strong>Tersambung</strong> ${deck.via === 'peer' ? `ke perangkat lain (kode ${esc(deck.code)})` : 'di browser ini'}.</p>${list}<div class="btns" style="margin-top:12px">${deck.code ? '<button class="btn" data-do="deck-off">Putuskan</button>' : ''}</div>`
    : `<p>${esc(deck.error || (deck.code ? 'Menyambung ke Mixdeck…' : same ? 'Di perangkat ini: buka Mixdeck di tab lain, langsung tersambung. Dari phone atau tablet: tekan MixGrid di Mixdeck pada laptop, lalu pindai kode QR atau ketik kodenya.' : 'Di Mixdeck, tekan MixGrid, lalu pindai kode QR atau ketik kodenya di sini.'))}</p>
    <div class="row" style="align-items:end"><label class="f">Kode Mixdeck<input id="deckCode" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(deck.code)}"></label><button class="btn go" data-do="deck-on">Sambungkan</button></div>
    <div class="btns">${same ? `<a class="btn" href="${esc(here)}" target="_blank" rel="noopener">Buka Mixdeck</a>` : ''}${deck.code ? '<button class="btn" data-do="deck-off">Batal</button>' : ''}</div>`}`;
}
// Tidak menggambar ulang saat kode sedang diketik.
function drawDeck() { const el = $('deck'); if (el && document.activeElement?.id !== 'deckCode') el.innerHTML = deckPanel(); }
function saveCode(c) { try { c ? localStorage.setItem('mixgrid-deck', c) : localStorage.removeItem('mixgrid-deck'); } catch {} }
function joinDeck(text) { const c = codeOf(text); if (!c) return toast('Ketik kode yang tampil di Mixdeck'); saveCode(c); document.activeElement?.blur(); deck.connect(c); drawChip(); drawDeck(); }
function remotePanel() {
  const n = host?.clients.size || 0;
  let body = '<p>Pakai iPhone, iPad, atau Android sebagai pad nirkabel, tanpa memasang aplikasi. Komputer dan phone harus di Wi-Fi yang sama.</p><div class="btns"><button class="btn go" data-do="remote-on">Nyalakan</button></div>';
  if (remoteUrls) {
    const url = remoteUrls[0];
    if (!url) body = '<p>Komputer belum terhubung ke jaringan. Sambungkan ke Wi-Fi, lalu nyalakan lagi.</p><div class="btns"><button class="btn" data-do="remote-off">Matikan</button></div>';
    else {
      const q = qrcode(0, 'M'); q.addData(url); q.make();
      body = `<p>Pindai dengan kamera phone. Tersambung sekarang: <strong id="rc">${n}</strong>.</p><div class="qr">${q.createSvgTag({ cellSize: 4, margin: 0, scalable: true })}</div>
      <p>Atau buka ${remoteUrls.map((u) => `<code>${esc(u)}</code>`).join(' atau ')}</p><p>Siapa pun di jaringan ini yang punya kodenya bisa menekan pad. Kode berganti setiap kali dinyalakan.</p><div class="btns"><button class="btn" data-do="remote-off">Matikan</button></div>`;
    }
  }
  return `<h2>Phone dan tablet</h2>${body}`;
}
function lookPanel() {
  return `<h2>Tema</h2><div class="theme">${Object.entries(THEMES).map(([id, t]) => `<button data-theme-id="${id}" aria-pressed="${id === project.theme}" style="background:${t.bg}"><i style="background:linear-gradient(135deg,${t.a},${t.b},${t.c})"></i>${t.name}</button>`).join('')}</div>
  <h2>Grid</h2>${seg('view', project.view, [[4, '4×4'], [8, '8×8']])}<p>Grid 8×8 menampilkan empat bank sekaligus.</p>
  <h2>Suara</h2>${seg('sound', project.sound, [[true, 'Sampler aktif'], [false, 'MIDI saja']])}
  <label class="f">Volume utama<input type="range" id="master" min="0" max="1" step="0.01" value="${project.master}"></label>
  <h2>Kepekaan</h2><p>Untuk pad di controller.</p>${seg('curve', project.curve, [['soft', 'Lembut'], ['linear', 'Normal'], ['hard', 'Keras'], ['fixed', 'Tetap']])}
  <p>Untuk sentuhan di layar.</p>${seg('touchVel', project.touchVel, [['fixed', 'Tetap'], ['position', 'Makin atas makin keras']])}
  <label class="f">Kekuatan tetap ${project.fixedVel}<input type="range" id="fixedVel" min="1" max="127" value="${project.fixedVel}"></label>
  <h2>Set</h2><p>Set menyimpan semua bank, pad, dan sampel kamu dalam satu file.</p>
  <div class="btns">${canSave() ? '<button class="btn" data-do="export">Ekspor set</button>' : ''}<button class="btn" data-do="import">Impor set</button><button class="btn" data-do="resetall">Mulai dari awal</button></div>
  <h2>Keyboard</h2><p>Pad 1 sampai 16 ada di tombol 1 2 3 4, Q W E R, A S D F, dan Z X C V. Bank diganti dengan panah kiri dan kanan. Esc menghentikan semuanya.</p>`;
}

// ---------- File ----------
const canSave = () => !!(native || bridge || downloads || !embedded);
async function saveFile(name, text) {
  try {
    if (native) return (await native.save(name, text)) && toast('Tersimpan');
    if (bridge) return bridge.save(name, text);
    if (downloads) { await downloads.save({ filename: name, data: text }); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text])); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  } catch { toast('File tidak jadi disimpan'); }
}
const pick = (accept) => new Promise((ok) => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.onchange = () => ok(i.files[0]); i.click(); });
const b64 = (buf) => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;

async function addSample(file, b, p) {
  if (!file) return;
  if (file.size > 40e6) return toast('File terlalu besar, maksimal 40 MB');
  const id = `u:${Date.now().toString(36)}:${file.name.replace(/\.[^.]+$/, '').replace(/[^\w-]+/g, '-').slice(0, 30) || 'sampel'}`;
  try {
    const buf = await file.arrayBuffer(); audio.unlock(); await audio.load(id, buf);
    const kept = await samples.put(id, buf);
    commit((pr) => { const d = pr.banks[b].pads[p]; d.sound = id; if (!d.name || /^Pad \d+$/.test(d.name)) d.name = id.split(':')[2].slice(0, 24); });
    toast(kept ? 'Suara dimuat' : 'Suara dimuat, tetapi hanya untuk sesi ini');
  } catch { toast('File ini tidak bisa dibaca sebagai audio'); }
}
async function importSet(file) {
  if (!file) return;
  try {
    const raw = JSON.parse(await file.text());
    if (raw.app !== 'MixGrid') throw 0;
    for (const [id, s] of Object.entries(raw.samples || {})) if (/^u:[\w:-]{1,58}$/.test(id)) { const buf = unb64(s); await samples.put(id, buf); await audio.load(id, buf).catch(() => {}); }
    undo.push(JSON.stringify(project)); replace(sanitize(raw.project)); toast('Set dimuat');
  } catch { toast('File ini bukan set MixGrid'); }
}
function exportSet() {
  const used = new Set(project.banks.flatMap((b) => b.pads.map((p) => p.sound)));
  const s = {}; for (const [id, buf] of samples.mem) if (used.has(id)) s[id] = b64(buf);
  saveFile('MixGrid-set.json', JSON.stringify({ app: 'MixGrid', project, samples: s }));
}

// ---------- Ajari pad ----------
function startLearn(portId) {
  const x = engine.byId.get(portId); if (!x) return;
  engine.panic(); learnState = { portId, name: x.port.name, map: {}, step: -1, size: 16 };
  project.view = 4; setMode('main'); drawLearn();
}
function drawLearn() {
  const L = learnState, bar = $('learnbar'); bar.hidden = !L;
  document.querySelectorAll('.aim').forEach((e) => e.classList.remove('aim'));
  if (!L) return;
  if (L.step < 0) bar.innerHTML = `<p>Berapa pad di ${esc(L.name)}?</p>${[8, 16, 64].map((n) => `<button class="btn" data-size="${n}">${n}</button>`).join('')}<button class="btn" data-l="cancel">Batal</button>`;
  else if (L.step < L.size) {
    bar.innerHTML = `<p>Tekan pad yang posisinya sama dengan yang bergaris. ${L.step + 1} dari ${L.size}</p><button class="btn" data-l="skip">Lewati</button><button class="btn" data-l="cancel">Batal</button>`;
    $('grid').querySelector(`[data-slot="${L.step}"]`)?.classList.add('aim');
  } else {
    const n = L.step - L.size;
    bar.innerHTML = `<p>Opsional: tekan tombol controller untuk bank ${LET[n]}.</p><button class="btn go" data-l="done">Selesai</button><button class="btn" data-l="cancel">Batal</button>`;
  }
}
engine.learning = (port, bytes) => {
  const L = learnState;
  if (!L || port.id !== L.portId) return false;
  const hi = bytes[0] & 0xf0;
  if (L.step < 0 || !(hi === 0x90 || hi === 0xb0) || !bytes[2]) return true;
  const key = `${bytes[0]}:${bytes[1]}`;
  if (key in L.map) return true;
  L.map[key] = L.step < L.size ? L.step : 64 + L.step - L.size;
  nextLearn(); return true;
};
function nextLearn() { const L = learnState; L.step++; if (L.step >= L.size + BANKS) endLearn(true); else drawLearn(); }
function endLearn(ok) {
  const L = learnState; learnState = null; drawLearn();
  if (ok && Object.keys(L.map).length) { commit((p) => { p.learn[L.name] = L.map; }); toast('Controller siap dipakai'); }
  engine.portsChanged(); drawAll();
}

// ---------- Input ----------
const grid = $('grid');
// Menyalakan audio bisa memakan 100 ms, jadi tidak pernah dilakukan sebelum pesan pad terkirim.
const wake = () => { audio.unlock(); };
for (const e of ['pointerup', 'touchend', 'keyup']) addEventListener(e, wake, { passive: true, capture: true });
grid.addEventListener('pointerdown', (e) => {
  const el = e.target.closest('.pad'); if (!el || e.button > 0) return;
  e.preventDefault(); try { grid.setPointerCapture(e.pointerId); } catch {}
  const [b, p] = el.dataset.k.split(':').map(Number);
  let vel = project.fixedVel;
  if (project.touchVel === 'position') { const r = el.getBoundingClientRect(); vel = Math.round(Math.max(20, Math.min(127, 127 - ((e.clientY - r.top) / r.height) * 100))); }
  engine.hit(b, p, vel, `t:${e.pointerId}`, e.timeStamp);
  if (mode === 'edit' && (sel !== p || engine.bank !== b)) { sel = p; if (b !== engine.bank) engine.setBank(b); else { document.querySelector('.sel')?.classList.remove('sel'); padEls.get(`${b}:${p}`)?.classList.add('sel'); drawPanel(); } }
});
const up = (e) => engine.release(`t:${e.pointerId}`);
addEventListener('pointerup', up); addEventListener('pointercancel', up);
for (const t of ['contextmenu', 'touchmove', 'dragstart']) grid.addEventListener(t, (e) => e.preventDefault(), { passive: false });
grid.addEventListener('dragover', (e) => e.preventDefault());
grid.addEventListener('drop', (e) => {
  e.preventDefault(); const el = e.target.closest('.pad');
  if (el && !isRemote) { const [b, p] = el.dataset.k.split(':').map(Number); addSample(e.dataTransfer.files[0], b, p); }
});
addEventListener('keydown', (e) => {
  if (e.target.closest?.('input,select') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Escape') { if (learnState) endLearn(false); engine.panic(); return; }
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') return engine.setBank((engine.bank + (e.key === 'ArrowRight' ? 1 : BANKS - 1)) % BANKS);
  const i = KEYS.indexOf(e.code.replace(/^(Key|Digit)/, ''));
  if (i >= 0 && e.code.length <= 6 && !e.repeat) engine.hit(engine.bank, i, project.fixedVel, 'k:' + e.code, e.timeStamp);
});
addEventListener('keyup', (e) => engine.release('k:' + e.code));
addEventListener('blur', () => { engine.releaseAll('t:'); engine.releaseAll('k:'); });
$('stop').onclick = () => { engine.panic(); if (isRemote) drawGrid(); };
$('chip').onclick = () => { if (!isRemote) setMode('link'); };
$('nav').onclick = (e) => { const b = e.target.closest('button'); if (b) { if (learnState) endLearn(false); setMode(b.dataset.mode); } };
$('banks').addEventListener('pointerdown', (e) => { const b = e.target.closest('button'); if (b) engine.setBank(+b.dataset.bank); });
$('banks').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) engine.setBank(+b.dataset.bank); });
$('learnbar').onclick = (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.size) { learnState.size = +b.dataset.size; learnState.step = 0; project.view = learnState.size === 64 ? 8 : 4; drawBanks(); drawGrid(); drawLearn(); }
  else if (b.dataset.l === 'skip') nextLearn(); else endLearn(b.dataset.l === 'done');
};

const cur = () => project.banks[engine.bank].pads[sel];
const settle = () => { const k = `${engine.bank}:${sel}`; engine.toggled.delete(k); engine.stop(k, true); };
$('panel').addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const s = b.closest('[data-seg]')?.dataset.seg;
  if (s === 'mode') { settle(); return commit(() => { cur().mode = b.dataset.v; }); }
  if (s) return commit((p) => { p[s] = s === 'view' ? +b.dataset.v : s === 'sound' ? b.dataset.v === 'true' : b.dataset.v; if (s === 'sound') audio.stopAll(); });
  if (b.dataset.color !== undefined) return commit(() => { cur().color = b.dataset.color || null; });
  if (b.dataset.themeId) { commit((p) => { p.theme = b.dataset.themeId; }); return drawTheme(); }
  if (b.dataset.learn) return startLearn(b.dataset.learn);
  const bi = engine.bank, pi = sel;
  switch (b.dataset.do) {
    case 'sample': return addSample(await pick('audio/*'), bi, pi);
    case 'undo': if (undo.length) replace(sanitize(JSON.parse(undo.pop()))); return;
    case 'copy': clip = JSON.stringify(cur()); drawPanel(); return toast('Pad disalin');
    case 'paste': settle(); return commit((p) => { const { num, ch } = cur(); p.banks[bi].pads[pi] = { ...JSON.parse(clip), num, ch }; });
    case 'resetbank': engine.panic(); return commit((p) => { p.banks[bi] = defaultProject().banks[bi]; });
    case 'export': return exportSet();
    case 'import': return importSet(await pick('.json,application/json'));
    case 'resetall': undo.push(JSON.stringify(project)); replace(defaultProject()); return toast('Set dikembalikan. Buka Edit untuk mengurungkan.');
    case 'mixxx-save': return saveFile('MixGrid.midi.xml', mixxxMapping(project));
    case 'mixxx-install': { const f = await native.installMixxx(mixxxMapping(project)).catch(() => null); return f ? toast('Mapping terpasang. Buka ulang Mixxx.') : toast('Folder Mixxx belum ada. Jalankan Mixxx sekali, atau simpan filenya.'); }
    case 'deck-on': return joinDeck($('deckCode').value);
    case 'deck-off': saveCode(''); deck.disconnect(); drawChip(); return drawDeck();
    case 'remote-on': b.disabled = true; try { remoteUrls = (await native.remoteStart()).urls; } catch { toast('Mode nirkabel gagal dinyalakan'); } return drawPanel();
    case 'remote-off': await native.remoteStop(); remoteUrls = null; return drawPanel();
  }
});
$('panel').addEventListener('input', (e) => {
  const id = e.target.id, v = e.target.value;
  if (id === 'master') { project.master = +v; audio.setLevel(+v); save(); }
  if (id === 'eGain') { cur().gain = +v; save(); }
});
$('panel').addEventListener('change', (e) => {
  const t = e.target, v = t.value;
  if (t.dataset.role) return commitRole(t.dataset.role, v);
  if (t.id === 'guide') { guide = v; return drawPanel(); }
  const set = { eName: (d) => { d.name = v; }, eSound: (d) => { d.sound = v || null; }, eChoke: (d) => { d.choke = +v; }, ePitch: (d) => { d.pitch = +v; }, eType: (d) => { d.type = v; },
    eNum: (d) => { d.num = Math.max(0, Math.min(127, Math.round(+v) || 0)); }, eCh: (d) => { d.ch = v ? +v : null; },
    eMx: (d) => { const a = ACTIONS.get(v); d.md = a?.md ?? null; d.mx = a?.mx ?? null; d.fb = a?.fb ?? null; } }[t.id];
  if (set) { settle(); return commit(() => set(cur())); }
  if (t.id === 'eBank') commit((p) => { p.banks[engine.bank].name = v; });
  if (t.id === 'fixedVel') commit((p) => { p.fixedVel = +v; });
});
function commitRole(key, role) {
  commit((p) => {
    p.roles[key] = role;
    // Port yang menerima pesan MixGrid tidak boleh sekaligus dibaca sebagai controller, supaya tidak berputar.
    if (role === 'app') p.roles['in:' + key.slice(4)] = 'feedback';
  }, { panel: false });
  engine.portsChanged();
}

// ---------- Mulai ----------
drawAll();
setInterval(drawLat, 500);
addEventListener('resize', drawChip);
const keepAwake = () => { if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').catch(() => {}); };
addEventListener('pointerup', keepAwake, { once: true }); document.addEventListener('visibilitychange', keepAwake);
if (!isRemote) {
  addEventListener('pagehide', () => { saveNow(); engine.shutdown(); });
  const fromHash = () => { if (/^#deck-/.test(location.hash)) { const h = location.hash; history.replaceState(null, '', location.pathname + location.search); joinDeck(h); return true; } };
  addEventListener('hashchange', fromHash);
  if (!fromHash()) { let c = ''; try { c = codeOf(localStorage.getItem('mixgrid-deck')); } catch {} if (c && !embedded) deck.connect(c); }
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !embedded && document.querySelector('link[rel=manifest]')) navigator.serviceWorker.register('sw.js').catch(() => {});
  desktopMidi(midi, native);
  if (native) {
    host = hostRemote(engine, native, () => ({ ...project, learn: {}, roles: {} }));
    host.onclients = (n) => { if ($('rc')) $('rc').textContent = n; };
  }
  if (bridge) androidMidi(midi, bridge);
  else if (!embedded) webMidi(midi).then((s) => { midiStatus = s; drawChip(); if (mode === 'link') drawPanel(); });
  samples.all().then((m) => { for (const [id, buf] of m) audio.load(id, buf).catch(() => {}); if (mode === 'edit') drawPanel(); });
  window.claude?.use?.('downloads').then((d) => { downloads = d; if (d && mode !== 'main') drawPanel(); }).catch(() => {});
}
