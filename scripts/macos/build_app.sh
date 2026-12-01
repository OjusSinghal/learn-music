#!/bin/bash
# Builds "Learn Music.app" — a clickable macOS app that starts the local
# Learn Music server (port 8080) and opens it in the browser.
#
#   bash scripts/macos/build_app.sh            # build + install + Dock + Desktop shortcut
#   bash scripts/macos/build_app.sh --no-dock  # skip adding to the Dock
#   bash scripts/macos/build_app.sh --no-desktop
#
# Installs to /Applications (falls back to ~/Applications if not writable).
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
REPO_DIR="$(cd "$HERE/../.." && pwd)"
APP_NAME="Learn Music"
BUNDLE_ID="com.ojus.learnmusic"
ICON_SRC="$HERE/AppIcon.png"

ADD_DOCK=1
ADD_DESKTOP=1
for arg in "$@"; do
  case "$arg" in
    --no-dock) ADD_DOCK=0 ;;
    --no-desktop) ADD_DESKTOP=0 ;;
  esac
done

if [ -w /Applications ]; then DEST_DIR="/Applications"; else DEST_DIR="$HOME/Applications"; fi
mkdir -p "$DEST_DIR"
APP="$DEST_DIR/$APP_NAME.app"

echo "▶ Building $APP"
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"

# Launcher logic (self-contained copy) + repo path baked in.
cp "$HERE/launch.sh" "$APP/Contents/Resources/launch.sh"
chmod +x "$APP/Contents/Resources/launch.sh"

cat > "$APP/Contents/MacOS/LearnMusic" <<EOF
#!/bin/bash
export LEARN_MUSIC_REPO="$REPO_DIR"
exec /bin/bash "\$(dirname "\$0")/../Resources/launch.sh" "\$@"
EOF
chmod +x "$APP/Contents/MacOS/LearnMusic"

ICON_KEY=""
if [ -f "$ICON_SRC" ]; then
  echo "▶ Generating AppIcon.icns"
  TMP_ICONSET="$(mktemp -d)/AppIcon.iconset"
  mkdir -p "$TMP_ICONSET"
  for size in 16 32 128 256 512; do
    sips -s format png -z $size $size "$ICON_SRC" --out "$TMP_ICONSET/icon_${size}x${size}.png" >/dev/null
    double=$((size * 2))
    sips -s format png -z $double $double "$ICON_SRC" --out "$TMP_ICONSET/icon_${size}x${size}@2x.png" >/dev/null
  done
  iconutil -c icns "$TMP_ICONSET" -o "$APP/Contents/Resources/AppIcon.icns"
  rm -rf "$(dirname "$TMP_ICONSET")"
  ICON_KEY="<key>CFBundleIconFile</key><string>AppIcon</string>"
fi

cat > "$APP/Contents/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>$APP_NAME</string>
  <key>CFBundleDisplayName</key><string>$APP_NAME</string>
  <key>CFBundleIdentifier</key><string>$BUNDLE_ID</string>
  <key>CFBundleExecutable</key><string>LearnMusic</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleVersion</key><string>1.0</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>LSMinimumSystemVersion</key><string>10.13</string>
  <key>LSUIElement</key><false/>
  <key>NSHighResolutionCapable</key><true/>
  $ICON_KEY
</dict>
</plist>
EOF

# Ad-hoc sign so Gatekeeper/LaunchServices treat it as a proper local app.
codesign --force --deep -s - "$APP" >/dev/null 2>&1 || true
xattr -dr com.apple.quarantine "$APP" 2>/dev/null || true
touch "$APP"
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$APP" >/dev/null 2>&1 || true

if [ "$ADD_DESKTOP" = 1 ]; then
  echo "▶ Creating Desktop shortcut"
  rm -f "$HOME/Desktop/$APP_NAME" "$HOME/Desktop/$APP_NAME.app"
  if ! /usr/bin/osascript -e "tell application \"Finder\" to make alias file to (POSIX file \"$APP\" as alias) at (path to desktop folder)" \
        -e "tell application \"Finder\" to set name of result to \"$APP_NAME\"" >/dev/null 2>&1; then
    ln -sfn "$APP" "$HOME/Desktop/$APP_NAME"
  fi
fi

if [ "$ADD_DOCK" = 1 ]; then
  ENCODED_PATH="file://$(python3 -c 'import sys, urllib.parse; print(urllib.parse.quote(sys.argv[1]))' "$APP")/"
  if defaults read com.apple.dock persistent-apps 2>/dev/null | grep -q "$(basename "$APP" | sed 's/ /%20/g')"; then
    echo "▶ Already in the Dock"
  else
    echo "▶ Adding to the Dock"
    defaults write com.apple.dock persistent-apps -array-add \
      "<dict><key>tile-data</key><dict><key>file-data</key><dict><key>_CFURLString</key><string>$ENCODED_PATH</string><key>_CFURLStringType</key><integer>15</integer></dict></dict></dict>"
    killall Dock
  fi
fi

echo "✅ Done: $APP"
