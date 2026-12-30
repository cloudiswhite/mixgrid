// Menggabungkan semua sumber menjadi satu berkas: dist/index.html.
import { build } from 'esbuild';
import fs from 'node:fs';
const b64 = (f, t) => `data:${t};base64,${fs.readFileSync(f).toString('base64')}`;
const worker = (await build({ entryPoints: ['src/worker.js'], bundle: true, minify: true, format: 'iife', target: ['chrome87', 'safari15'], write: false })).outputFiles[0].text;
const js = (await build({ entryPoints: ['src/ui.js'], define: { __WORKER__: JSON.stringify(worker) }, bundle: true, format: 'iife', target: ['chrome87', 'safari15'], write: false, charset: 'utf8' })).outputFiles[0].text.replaceAll('</script', '<\\/script');
const css = fs.readFileSync('src/style.css', 'utf8').replace('__FONT__', b64('node_modules/@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2', 'font/woff2'));
const put = { __ICON__: b64('assets/icon-192.png', 'image/png'), __MARK__: b64('assets/mark.png', 'image/png'), __WORD__: b64('assets/word.png', 'image/png'), __CSS__: css, __JS__: js, __PACK__: fs.readFileSync('samples/pack.json', 'utf8') };
let html = fs.readFileSync('src/index.html', 'utf8');
for (const [k, v] of Object.entries(put)) html = html.replaceAll(k, () => v);
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/index.html', html.replace('__HEAD__', ''));
// Versi web di akar repo untuk GitHub Pages: bisa dipasang ke layar utama dan tetap terbuka tanpa internet.
fs.writeFileSync('index.html', html.replace('__HEAD__', '<link rel="manifest" href="manifest.webmanifest">\n'));
fs.copyFileSync('assets/icon-192.png', 'icon-192.png'); fs.copyFileSync('assets/icon-512.png', 'icon-512.png');
fs.writeFileSync('manifest.webmanifest', JSON.stringify({ name: 'MixGrid', short_name: 'MixGrid', description: 'Performance pads untuk Mixdeck dan aplikasi DJ lain', lang: 'id', start_url: './', scope: './', display: 'standalone', background_color: '#000000', theme_color: '#000000', icons: [192, 512].map((s) => ({ src: `icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose: 'any maskable' })) }, null, 2));
fs.copyFileSync('src/sw.js', 'sw.js');
console.log('dist/index.html', Math.round(html.length / 1024), 'KB');
