#!/usr/bin/env bash
# Run from the repository root. Supply absolute SDK and signing paths outside the checkout.
set -euo pipefail
: "${ANDROID_TOOLS:?SDK build-tools 35 directory required}" "${ANDROID_JAR:?android-35/android.jar required}"
: "${ANDROID_KEYSTORE:?Signing keystore required}" "${ANDROID_PASS_FILE:?Store password file required}"
version=$(node -p "require('./package.json').version")
# Keep two digits for Android-only revisions without changing the saved game's version.
revision=2
game_code=$(node -p "require('./package.json').version.split('.').reduce((n,x)=>n*100+Number(x),0)")
code=$((game_code * 100 + revision))
out="${1:-Hearthside-Life-$version.apk}"
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
npm run build
mkdir -p "$tmp"/{classes,assets,res/drawable-nodpi}
cp Hearthside-Life.html "$tmp/assets/index.html"
cp docs/icon-192.png "$tmp/res/drawable-nodpi/icon.png"
java com.sun.tools.javac.Main -source 8 -target 8 -Xlint:-options -bootclasspath "$ANDROID_JAR:$ANDROID_TOOLS/core-lambda-stubs.jar" \
    -d "$tmp/classes" platform/android/MainActivity.java
"$ANDROID_TOOLS/d8" --min-api 26 --lib "$ANDROID_JAR" --output "$tmp" "$tmp"/classes/com/hearthside/pixel/*.class
"$ANDROID_TOOLS/aapt" package -f -M platform/android/AndroidManifest.xml -I "$ANDROID_JAR" -S "$tmp/res" \
    -A "$tmp/assets" --version-name "$version" --version-code "$code" -F "$tmp/base.apk"
(cd "$tmp" && zip -q base.apk classes.dex)
"$ANDROID_TOOLS/zipalign" -f 4 "$tmp/base.apk" "$tmp/aligned.apk"
"$ANDROID_TOOLS/apksigner" sign --ks "$ANDROID_KEYSTORE" --ks-pass "file:$ANDROID_PASS_FILE" \
    --v4-signing-enabled false --out "$out" "$tmp/aligned.apk"
"$ANDROID_TOOLS/apksigner" verify --verbose "$out"
"$ANDROID_TOOLS/zipalign" -c 4 "$out"
unzip -p "$out" assets/index.html | cmp Hearthside-Life.html -
"$ANDROID_TOOLS/aapt" dump badging "$out" | grep -E '^(package|sdkVersion|targetSdkVersion|launchable-activity):'
