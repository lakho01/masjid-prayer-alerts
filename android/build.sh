#!/bin/bash
# Builds the app without Gradle. Needs aapt, dalvik-exchange, zipalign and apksigner (all in Ubuntu), Java, and FRAMEWORK, an android.jar for API 31 to 33 (aapt cannot read newer ones).
# KEYSTORE and KEYSTORE_PASS sign it. An update only installs over an app that was signed with the same key.
set -euo pipefail
cd "$(dirname "$0")"; export JAVA_TOOL_OPTIONS=; O=build; rm -rf $O; mkdir -p $O/gen $O/cls $O/assets/page
cp -r ../docs/. $O/assets/page/; rm -f $O/assets/page/{widget.js,.nojekyll,icon-512.png,*.apk}
# TEST=1 adds a screen that shows every size, for emulator.sh.
M=AndroidManifest.xml; EXTRA=; if [ -n "${TEST:-}" ]; then mkdir $O/m; sed 's#</application>#<activity android:name=".Gallery" android:exported="true"/></application>#' $M > $O/m/$M; M=$O/m/$M; EXTRA=test/Gallery.java; fi
aapt package -f -m -J $O/gen -M $M -S res -A $O/assets -I "$FRAMEWORK" -F $O/raw.apk
javac -nowarn --release 8 -cp "$FRAMEWORK" -d $O/cls $O/gen/io/github/lakho01/prayertimes/R.java java/io/github/lakho01/prayertimes/*.java $EXTRA 2>&1 | grep -v 'warning' || true
dalvik-exchange --dex --min-sdk-version=26 --output=$O/classes.dex $O/cls
(cd $O && aapt add raw.apk classes.dex >/dev/null)
zipalign -f 4 $O/raw.apk $O/aligned.apk
apksigner sign --ks "$KEYSTORE" --ks-pass env:KEYSTORE_PASS --out $O/prayer-times.apk $O/aligned.apk
apksigner verify $O/prayer-times.apk; ls -l $O/prayer-times.apk
