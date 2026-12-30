# MixGrid

Pad controller untuk [Mixdeck](https://github.com/cloudiswhite/mixdeck), dan alat musik mandiri dengan suara serta template sendiri.

- **Template**: House, Techno, Trap, Drum & Bass, Reggaeton, Koplo, Lo-fi, Amapiano, Funk & Disko, Boom Bap, UK Garage, Funkot, Dangdut, Latin & Akustik, Synthwave, Band Ibadah, Keyboard Pro (akor penuh dengan pad berlapis), Gaya Keyboard (karakter Roland, Yamaha, Nord, dan Korg), Gereja (pad ibadah di 12 nada dasar), Mixdeck penuh, dan Kosong. Bank A sampai D memakai suara MixGrid, bank E sampai H mengendalikan Mixdeck.
- **Pustaka**: 181 suara dan 84 loop. 67 suara adalah rekaman alat musik asli (drum akustik, perkusi, grand piano, harpa, vibraphone, organ pipa, dan lainnya) dengan lapisan pukulan dan nada; sisanya disintesis di `src/sounds.js`. File audio sendiri juga bisa dimuat, dan rekaman satu nada dari keyboard bisa diubah menjadi pad tanpa putus. Suara "Gaya" adalah sintesis yang meniru karakter, bukan suara pabrik; MixGrid tidak berafiliasi dengan merek mana pun.
- **Pola**: step sequencer 1 sampai 4 bar, rekam langsung, swing, metronom, dan ulang otomatis.
- **Mixdeck**: tempo dan awal bar mengikuti deck yang paling keras (pesan `clock` di MixDeck Link).
- **Suara per pad**: volume, nada, kiri-kanan, filter, echo, dan reverb. Hasil permainan bisa direkam ke WAV.

## Versi web

`index.html`, `sw.js`, `manifest.webmanifest`, dan `icon-*.png` di akar repo adalah hasil `npm run build`. Jangan diedit langsung; ubah berkas di `src/`.

Nyalakan di *Settings, Pages, Deploy from a branch, main, / (root)*. Alamatnya menjadi `https://cloudiswhite.github.io/mixgrid/`.

- **Laptop yang sama**: MixGrid dan Mixdeck langsung tersambung antar-tab karena domainnya sama (`cloudiswhite.github.io`).
- **Phone dan tablet**: tekan *MixGrid* di Mixdeck, lalu pindai kode QR.
- Pesan yang dipakai dijelaskan di `docs/LINK-PROTOCOL.md` pada repo Mixdeck.

Uji bersama: `node test/mixdeck.mjs <folder repo mixdeck>`.

Performance pads untuk DJ dan produser. Satu kode sumber untuk Windows, macOS, Linux, Android, browser, dan mode nirkabel iPhone/iPad.

## Sumber rekaman

Rekaman berasal dari [VCSL](https://github.com/sgossner/VCSL) (Versilian Studios) dan [Virtuosity Drums](https://github.com/sfzinstruments/virtuosity_drums), keduanya berlisensi CC0 1.0 sehingga bebas dipakai, termasuk untuk karya komersial. Daftar dan cara mengolahnya ada di `samples/daftar.mjs`. Untuk membuat ulang `samples/pack.json` dan `src/rekaman.js` (perlu ffmpeg dan curl): `node samples/build.mjs`, lalu `npm run build`.

## Memasang

- **Windows**: ekstrak `MixGrid-Windows.zip`, jalankan `MixGrid.exe`. SmartScreen: pilih *More info, Run anyway*. Pasang loopMIDI dan buat satu port untuk terhubung ke aplikasi lain.
- **Mac**: `arm64` untuk Apple Silicon, `x64` untuk Intel. Ekstrak, pindahkan ke Applications, buka sekali, lalu izinkan di *System Settings, Privacy & Security, Open Anyway*.
- **Linux**: `chmod +x MixGrid-Linux.AppImage`, lalu jalankan.
- **Android 6 ke atas**: buka `MixGrid-Android.apk`, izinkan pemasangan dari sumber ini. Android System WebView harus versi 111 atau lebih baru.
- **iPhone dan iPad**: di MixGrid komputer buka *Koneksi, Phone dan tablet, Nyalakan*, lalu pindai kode QR.

Paket belum memakai sertifikat berbayar, jadi peringatan sistem saat pertama dibuka itu wajar.

## Batasan

- Controller harus mengirim MIDI. Perangkat yang hanya memakai protokol sendiri (sebagian Native Instruments) perlu mode MIDI-nya diaktifkan dulu.
- Di Windows satu port controller biasanya hanya bisa dipakai satu aplikasi. Matikan controller itu di aplikasi DJ, lalu pakai port MixGrid.
- Profil LED dibuat dari dokumentasi pabrikan dan belum diuji di perangkat fisik.

## Pengembangan

`npm install`, `npm start`, `npm test`, `npm run build`. Uji browser: `node test/browser.mjs`. Paket desktop: `npx electron-builder --win --mac --linux`. APK: `android/build.sh`.

| Folder | Isi |
| --- | --- |
| `src/engine.js` | mesin pad, bank, dan pesan MIDI |
| `src/sounds.js`, `src/audio.js` | pustaka suara, loop, efek, dan perekam |
| `src/clock.js` | tempo, loop, sequencer, dan sinkron Mixdeck |
| `src/templates.js` | template |
| `src/devices.js` | profil controller dan LED |
| `src/mixxx.js` | pembuat mapping Mixxx |
| `src/remote.js`, `electron/remote-server.js` | mode nirkabel |
| `android/` | aplikasi Android dan port MIDI virtual |

Kunci `android/mixgrid.keystore` dan `android/keystore.pass` sengaja tidak masuk repo. Simpan di tempat aman. Tanpa keduanya, pembaruan APK tidak bisa dipasang di atas versi lama.
