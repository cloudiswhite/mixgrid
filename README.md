# MixGrid

Pad controller untuk [Mixdeck](https://github.com/cloudiswhite/mixdeck): hot cue, loop, stem, EQ kill, sampler, beat jump, dan Beat FX.

## Versi web

`index.html`, `sw.js`, `manifest.webmanifest`, dan `icon-*.png` di akar repo adalah hasil `npm run build`. Jangan diedit langsung; ubah berkas di `src/`.

Nyalakan di *Settings, Pages, Deploy from a branch, main, / (root)*. Alamatnya menjadi `https://cloudiswhite.github.io/mixgrid/`.

- **Laptop yang sama**: MixGrid dan Mixdeck langsung tersambung antar-tab karena domainnya sama (`cloudiswhite.github.io`).
- **Phone dan tablet**: tekan *MixGrid* di Mixdeck, lalu pindai kode QR.
- Pesan yang dipakai dijelaskan di `docs/LINK-PROTOCOL.md` pada repo Mixdeck.

Uji bersama: `node test/mixdeck.mjs <folder repo mixdeck>`.

Performance pads untuk DJ dan produser. Satu kode sumber untuk Windows, macOS, Linux, Android, browser, dan mode nirkabel iPhone/iPad.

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
| `src/devices.js` | profil controller dan LED |
| `src/mixxx.js` | pembuat mapping Mixxx |
| `src/remote.js`, `electron/remote-server.js` | mode nirkabel |
| `android/` | aplikasi Android dan port MIDI virtual |

Kunci `android/mixgrid.keystore` dan `android/keystore.pass` sengaja tidak masuk repo. Simpan di tempat aman. Tanpa keduanya, pembaruan APK tidak bisa dipasang di atas versi lama.
