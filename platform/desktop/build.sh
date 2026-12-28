#!/usr/bin/env bash
# Run after npm run build. Dependencies: NSIS 3.11+, dpkg-deb, ImageMagick.
set -euo pipefail
umask 022
out=$(realpath -m "${1:-../desktop}")
mkdir -p "$out"
version=$(node -p "require('./package.json').version")
cmp Hearthside-Life.html docs/index.html
grep -q "Pixel Edition $version" Hearthside-Life.html
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
pkg="$tmp/linux"
mkdir -p "$pkg/DEBIAN"
cat > "$pkg/DEBIAN/control" <<EOF
Package: hearthside-life
Version: $version
Architecture: all
Section: games
Priority: optional
Maintainer: felixarvid2 <318008888+felixarvid2@users.noreply.github.com>
Depends: xdg-utils
Recommends: chromium | firefox-esr | firefox | www-browser
Description: Hearthside Life, Pixel Edition
 Offline isometric life simulation with family stories, home
 design, and custom neighbourhoods. Uses your installed browser.
EOF
install -Dm755 platform/desktop/hearthside-life "$pkg/usr/bin/hearthside-life"
install -Dm644 platform/desktop/hearthside-life.desktop "$pkg/usr/share/applications/hearthside-life.desktop"
install -Dm644 docs/icon-512.png "$pkg/usr/share/icons/hicolor/512x512/apps/hearthside-life.png"
install -Dm644 Hearthside-Life.html "$pkg/usr/share/hearthside-life/index.html"
dpkg-deb --root-owner-group --build "$pkg" "$out/Hearthside-Life-$version-linux.deb"
cp platform/desktop/setup.nsi Hearthside-Life.html "$tmp"
convert docs/icon-512.png -define icon:auto-resize=256,128,64,48,32,16 "$tmp/game.ico"
makensis -V2 "-DVERSION=$version" "-DOUTFILE=$out/Hearthside-Life-$version-windows-x64.exe" "$tmp/setup.nsi"
