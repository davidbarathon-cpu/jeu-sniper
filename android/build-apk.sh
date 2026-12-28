#!/bin/bash
# Fabrique dist/dernier-souffle.apk sans Android Studio ni Gradle.
# Ubuntu : apt install aapt zipalign apksigner dalvik-exchange android-sdk-platform-23 openjdk-17-jdk-headless
set -euo pipefail
cd "$(dirname "$0")"; ROOT=$(cd .. && pwd); O=$ROOT/build/apk; AJ=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
[ -f "$ROOT/build/index.html" ] || { echo "Lancez d'abord : npm run build"; exit 1; }
rm -rf "$O"; mkdir -p "$O/classes" "$O/assets" "$ROOT/dist"; cp "$ROOT/build/index.html" "$O/assets/"
javac -nowarn -source 8 -target 8 -encoding UTF-8 -bootclasspath "$AJ" -d "$O/classes" $(find java stubs -name '*.java') 2>&1 | grep -v -E 'warning|Picked up|^Note' || true
rm -rf "$O/classes/android"   # les stubs ne servent qu'a compiler
dalvik-exchange --dex --min-sdk-version=24 --output="$O/classes.dex" "$O/classes" 2>&1 | grep -v 'Picked up' || true
aapt package -f -M AndroidManifest.xml -S res -A "$O/assets" -I "$AJ" -F "$O/a.apk"
(cd "$O" && aapt add a.apk classes.dex >/dev/null)
zipalign -f -p 4 "$O/a.apk" "$O/b.apk"
# Cle de signature : gardez-la, elle est exigee pour installer une mise a jour par-dessus l'ancienne version.
KS=${KEYSTORE:-$ROOT/android/cle-signature.jks}; PASS=${KEYSTORE_PASS:-derniersouffle}
[ -f "$KS" ] || keytool -genkeypair -keystore "$KS" -storepass "$PASS" -keypass "$PASS" -alias jeu -keyalg RSA -keysize 2048 -validity 20000 -dname "CN=Dernier Souffle" 2>/dev/null
apksigner sign --ks "$KS" --ks-pass "pass:$PASS" --min-sdk-version 24 --v1-signing-enabled false --v2-signing-enabled true --out "$ROOT/dist/dernier-souffle.apk" "$O/b.apk" 2>&1 | grep -v 'Picked up' || true
rm -f "$ROOT/dist/"*.idsig; ls -la "$ROOT/dist/dernier-souffle.apk"
