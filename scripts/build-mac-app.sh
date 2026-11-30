#!/bin/bash
# Builds "Ad Launcher.app": double-click to start the app, quit to stop it.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP="$ROOT/dist/Ad Launcher.app"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

command -v swiftc >/dev/null || { echo "Install Apple's developer tools first: xcode-select --install"; exit 1; }

rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"

echo "Compiling the app…"
swiftc -O -swift-version 5 -o "$APP/Contents/MacOS/AdLauncher" "$ROOT/mac/main.swift"

echo "Drawing the icon…"
swiftc -swift-version 5 -o "$TMP/icon" "$ROOT/mac/icon.swift"
"$TMP/icon" "$TMP/icon.png"
SET="$TMP/AppIcon.iconset"
mkdir "$SET"
for s in 16 32 128 256 512; do
  sips -z $s $s "$TMP/icon.png" --out "$SET/icon_${s}x${s}.png" >/dev/null
  sips -z $((s * 2)) $((s * 2)) "$TMP/icon.png" --out "$SET/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$SET" -o "$APP/Contents/Resources/AppIcon.icns"

cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>Ad Launcher</string>
  <key>CFBundleDisplayName</key><string>Ad Launcher</string>
  <key>CFBundleIdentifier</key><string>local.adlauncher.app</string>
  <key>CFBundleExecutable</key><string>AdLauncher</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>LSMinimumSystemVersion</key><string>12.0</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
  <key>ProjectPath</key><string>$ROOT</string>
</dict></plist>
PLIST

codesign --force --deep -s - "$APP" >/dev/null 2>&1 || true
echo "Built: $APP"

# Put a copy in Applications so Spotlight and Launchpad can find it.
# Set AD_LAUNCHER_NO_INSTALL=1 to build without touching Applications.
if [ -z "${AD_LAUNCHER_NO_INSTALL:-}" ] && [ -w /Applications ]; then
  rm -rf "/Applications/Ad Launcher.app"
  cp -R "$APP" /Applications/
  echo "Installed: /Applications/Ad Launcher.app"
fi
