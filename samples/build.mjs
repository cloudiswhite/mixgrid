// node samples/build.mjs: mengunduh rekaman CC0, mengolahnya, dan menulis samples/pack.json.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { execFile } from 'node:child_process'; import { promisify } from 'node:util';
import { LIST } from './daftar.mjs'; import { pitchOf } from '../src/audio.js';
const run = promisify(execFile), cache = process.env.CACHE || '/tmp/mixgrid-samples'; fs.mkdirSync(cache, { recursive: true });
const N = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], midi = (n) => N.indexOf(n.replace(/\d/, '')) + 12 * (+n.at(-1) + 1);
async function get(url) {
  const f = path.join(cache, crypto.createHash('md5').update(url).digest('hex') + path.extname(url)); if (fs.existsSync(f)) return f;
  await run('curl', ['-sSf', '--retry', '3', '-o', f + '.part', encodeURI(url).replaceAll('#', '%23')]); fs.renameSync(f + '.part', f); return f;
}
const pcm = async (args) => { const { stdout } = await run('ffmpeg', ['-v', 'error', ...args, '-f', 'f32le', '-ar', '44100', '-ac', '2', '-'], { encoding: 'buffer', maxBuffer: 1 << 28 }); return new Float32Array(stdout.buffer.slice(stdout.byteOffset, stdout.byteOffset + stdout.length)); };
async function zone(row, z) {
  const [id, , cat, dur, fx] = row, files = await Promise.all(z.s.map(([u]) => get(u)));
  const graph = z.s.map(([, v], i) => `[${i}:a]volume=${v}[m${i}]`).join(';') + ';' + z.s.map((_, i) => `[m${i}]`).join('') + `amix=inputs=${files.length}:normalize=0,aresample=44100,${fx}[o]`;
  let x = await pcm([...files.flatMap((f) => ['-i', f]), '-filter_complex', graph, '-map', '[o]']);
  // Mulai tepat di serangan suara, lalu potong dengan ekor yang memudar.
  const loop = id.startsWith('pro-'); let pk = 0; for (const v of x) pk = Math.max(pk, Math.abs(v));
  const gate = pk * (loop ? 0.3 : cat === 'Efek' ? 0.01 : z.n ? 0.05 : 0.12); let a = 0; while (a < x.length && Math.abs(x[a]) < gate) a++; a = Math.max(0, (a >> 1) - 66) * 2;
  const n = Math.min(Math.floor(dur * 44100), (x.length - a) >> 1); x = x.slice(a, a + n * 2);
  const fade = Math.floor(Math.min(n * 0.45, 44100 * 1.2)); let p2 = 0, side = 0, all = 0;
  // Tiap nada alat musik diletakkan di tengah, supaya melodi tidak melompat kiri kanan.
  if (z.n) { let l = 1e-9, r = 1e-9; for (let i = 0; i < n; i++) { l += x[i * 2] ** 2; r += x[i * 2 + 1] ** 2; } const m = Math.min(2.5, Math.max(0.4, (l / r) ** 0.25)); for (let i = 0; i < n; i++) { x[i * 2] /= m; x[i * 2 + 1] *= m; } }
 
  for (let i = 0; i < n; i++) { const g = (loop ? 1 : Math.min(1, (n - i) / fade) ** 1.6) * Math.min(1, (i + 1) / 20); x[i * 2] *= g; x[i * 2 + 1] *= g; p2 = Math.max(p2, Math.abs(x[i * 2]), Math.abs(x[i * 2 + 1])); side += (x[i * 2] - x[i * 2 + 1]) ** 2; all += x[i * 2] ** 2 + x[i * 2 + 1] ** 2; }
  for (let i = 0; i < x.length; i++) x[i] /= p2;
  // Drum: puncak dilunakkan sampai cukup padat, seperti di studio. Alat musik: tiap nada dibuat sama keras.
  const hit = Math.min(x.length, 17640), loud = () => { let s = 0, p = 0; for (let i = 0; i < x.length; i++) { if (i < hit) s += x[i] * x[i]; p = Math.max(p, Math.abs(x[i])); } return 20 * Math.log10(Math.sqrt(s / hit) / p); };
  const goal = { Kick: -8, Snare: -13, Hat: -17, Perkusi: -14, 'Alat musik': -15 }[cat], most = z.n ? 5 : 20;
  for (let k = 0; goal && k < most && loud() < goal; k++) { let p = 0; for (let i = 0; i < x.length; i++) { x[i] = Math.tanh(x[i] * 0.9) / 0.8; p = Math.max(p, Math.abs(x[i])); } for (let i = 0; i < x.length; i++) x[i] /= p; }
  const even = 0.89 * (z.n && !loop && goal ? Math.min(1, 10 ** ((goal - loud()) / 20)) : 1); for (let i = 0; i < x.length; i++) x[i] *= even;
  const mono = side / all < 0.02, L = new Float32Array(n); for (let i = 0; i < n; i++) L[i] = (x[i * 2] + x[i * 2 + 1]) / 2;
  let r, cents = null;
  if (z.n) { r = midi(z.n) + (row[6] || 0); const f = row[7] ? 0 : pitchOf(L, Math.floor(Math.min(n * 0.25, 13000)), 44100), d = f ? 69 + 12 * Math.log2(f / 440) - r : 0, near = d - 12 * Math.round(d / 12); cents = `nada ${r} terukur ${d.toFixed(2)}`; if (Math.abs(near) < 0.6) r = +(r + near).toFixed(2); }
  const tmp = path.join(cache, `${id}-${crypto.randomUUID()}`); fs.writeFileSync(tmp + '.raw', Buffer.from(x.buffer, 0, n * 8));
  await run('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', '44100', '-ac', '2', '-i', tmp + '.raw', ...(mono ? ['-ac', '1'] : []), '-c:a', 'libmp3lame', '-q:a', mono ? '3' : cat === 'Efek' ? '6' : '5', '-map_metadata', '-1', '-write_xing', '0', '-id3v2_version', '0', tmp + '.mp3']);
  const b = fs.readFileSync(tmp + '.mp3'); fs.rmSync(tmp + '.raw'); fs.rmSync(tmp + '.mp3');
  return { ...(z.n ? { r } : {}), ...(z.v ? { v: z.v } : {}), d: b.toString('base64'), info: `${(n / 44100).toFixed(2)}s ${mono ? 'mono' : 'stereo'} ${(b.length / 1024) | 0}KB ${cents ?? ''}` };
}
const out = {}, jobs = LIST.map((row) => async () => { try { out[row[0]] = { name: row[1], cat: row[2], z: await Promise.all(row[5].map((z) => zone(row, z))) }; } catch (e) { console.log('GAGAL', row[0], String(e.stderr || e.message).slice(0, 300)); process.exitCode = 1; } });
await Promise.all(Array.from({ length: 6 }, async () => { for (let j; (j = jobs.shift());) await j(); }));
const all = LIST.filter((r) => out[r[0]]), here = (f) => new URL(f, import.meta.url);
if (process.argv[2]) for (const r of all) console.log(r[0], out[r[0]].z.map((z) => z.info).join(' | '));
// Keterangan ikut kode program, isi rekamannya berkas terpisah yang ditanam saat npm run build.
fs.writeFileSync(here('../src/rekaman.js'), '// Dibuat oleh samples/build.mjs. Jangan diedit. [nama, kategori, zona: [nada MIDI atau 0, kekuatan minimum]]\nexport const REC = {\n' + all.map((r) => `  '${r[0]}': ${JSON.stringify([r[1], r[2], out[r[0]].z.map((z) => [z.r || 0, z.v || 0])])},`).join('\n') + '\n};\n');
fs.writeFileSync(here('pack.json'), JSON.stringify(Object.fromEntries(all.map((r) => [r[0], out[r[0]].z.map((z) => z.d)]))));
console.log(all.length, 'suara', Math.round(fs.statSync(here('pack.json')).size / 1024), 'KB');
