#!/bin/sh
# Membangun APK dengan paket Ubuntu: aapt apksigner zipalign libandroid-23-java dalvik-exchange default-jdk
set -e
cd "$(dirname "$0")"
JAR=/usr/lib/android-sdk/platforms/android-23/android.jar
rm -rf out && mkdir -p out/classes out/assets ../release
cp ../dist/index.html out/assets/
javac -nowarn -source 8 -target 8 -bootclasspath $JAR -d out/classes $(find src -name '*.java')
dalvik-exchange --dex --min-sdk-version=23 --output=out/classes.dex out/classes
aapt package -f -M AndroidManifest.xml -S res -A out/assets -I $JAR -0 arsc -F out/raw.apk
(cd out && aapt add raw.apk classes.dex >/dev/null)
zipalign -f -p 4 out/raw.apk out/aligned.apk
# Kunci ini harus disimpan: pembaruan aplikasi hanya diterima kalau ditandatangani kunci yang sama.
if [ ! -f mixgrid.keystore ]; then
  head -c 18 /dev/urandom | base64 > keystore.pass; chmod 600 keystore.pass
  keytool -genkeypair -keystore mixgrid.keystore -storepass:file keystore.pass -alias mixgrid -keyalg RSA -keysize 3072 -validity 10000 -dname CN=MixGrid
fi
apksigner sign --ks mixgrid.keystore --ks-pass file:keystore.pass --out ../release/MixGrid-Android.apk out/aligned.apk
apksigner verify --verbose --min-sdk-version 23 ../release/MixGrid-Android.apk | head -5
