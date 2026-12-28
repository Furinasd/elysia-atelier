#!/bin/bash
set -euo pipefail

case "${1:-}" in
  "") BUILD_ONLY=false ;;
  --build-only) BUILD_ONLY=true; shift ;;
  *) echo "Usage: $0 [--build-only]" >&2; exit 2 ;;
esac
[ "$#" -eq 0 ] || { echo "Usage: $0 [--build-only]" >&2; exit 2; }

ROOT="$(cd "$(dirname "$0")" && pwd -P)"
BUILD="$ROOT/Build"
APP="$BUILD/花笺.app"
DEST="$HOME/Applications/花笺.app"
LAUNCHER="$BUILD/花笺 Codex.app"
LAUNCHER_DEST="$HOME/Applications/花笺 Codex.app"
ICON_SOURCE="$ROOT/Design/StudioIcon.png"
ICONSET="$BUILD/AppIcon.iconset"

APP_VERSION="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$ROOT/Info.plist")"
APP_BUILD="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleVersion' "$ROOT/Info.plist")"
MIN_MACOS="$(/usr/bin/plutil -extract LSMinimumSystemVersion raw "$ROOT/Info.plist")"
SWIFT_TARGET="$(uname -m)-apple-macosx$MIN_MACOS"
# Keep Swift and its SDK together even when a parent command (such as
# /usr/bin/python3) exported the standalone Command Line Tools SDK.
SDKROOT="$(xcrun --sdk macosx --show-sdk-path)"
export SDKROOT
COMMON_VERSION="$(/usr/bin/sed -n 's/^SKIN_VERSION="\([^"]*\)"$/\1/p' "$ROOT/Engine/scripts/common-macos.sh")"
INJECTOR_VERSION="$(/usr/bin/sed -n 's/^const SKIN_VERSION = "\([^"]*\)";$/\1/p' "$ROOT/Engine/scripts/injector.mjs")"

case "$APP_BUILD" in ''|*[!0-9]*) echo "Invalid CFBundleVersion: $APP_BUILD" >&2; exit 1 ;; esac
[ -n "$APP_VERSION" ] || { echo "Missing CFBundleShortVersionString" >&2; exit 1; }
[ "$COMMON_VERSION" = "$APP_VERSION" ] || {
  echo "Version mismatch: Info.plist=$APP_VERSION common-macos.sh=${COMMON_VERSION:-missing}" >&2
  exit 1
}
[ "$INJECTOR_VERSION" = "$APP_VERSION" ] || {
  echo "Version mismatch: Info.plist=$APP_VERSION injector.mjs=${INJECTOR_VERSION:-missing}" >&2
  exit 1
}
# Use the same certificate across builds. Self-signed local identities can sign
# code without being trust anchors, so include matching (not only trusted) keys.
LOCAL_NAME='Elysia Theme Studio Local Signing'
SIGNER="${ELYSIA_SIGNING_IDENTITY:-}"
if [ -z "$SIGNER" ]; then
  SIGNER="$(/usr/bin/security find-identity -p codesigning "$HOME/Library/Keychains/login.keychain-db" |
    awk -v label="\"$LOCAL_NAME\"" 'index($0, label) {print $2}' | sort -u)"
fi
if ! [[ "$SIGNER" =~ ^[[:xdigit:]]{40}$ ]]; then
  echo "需要唯一的签名证书。首次本机构建请运行 ./setup-signing.sh；已有代码签名证书可通过 ELYSIA_SIGNING_IDENTITY 指定完整 SHA-1 指纹。" >&2
  exit 1
fi

# On subsequent installs require the new bundle to satisfy the installed DR.
check_upgrade_identity() {
  local installed="$1" incoming="$2" requirement
  [ -e "$installed" ] || return 0
  /usr/bin/codesign --verify --strict "$installed"
  requirement="$(/usr/bin/codesign -d -r- "$installed" 2>&1 | sed -nE 's/^#? *designated => //p')"
  [ -n "$requirement" ] && /usr/bin/codesign --verify --strict -R="$requirement" "$incoming" || {
    echo "签名身份与已安装版本不匹配，已停止安装：$installed" >&2
    return 1
  }
}
printf '正在构建 花笺 v%s (build %s)\n' "$APP_VERSION" "$APP_BUILD"

(cd "$ROOT" && /usr/bin/shasum -a 256 -c assets.sha256 >/dev/null)
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources" "$APP/Contents/Helpers"
HELPER="$APP/Contents/Helpers/CodexProcess"
xcrun clang -target "$SWIFT_TARGET" -fobjc-arc -Wall -O2 "$ROOT/Sources/CodexProcess.m" \
  -framework AppKit -framework Security -o "$HELPER"
codesign --force --sign "$SIGNER" --identifier io.github.furinasd.elysia-atelier.process "$HELPER"
codesign --verify --strict "$HELPER"
LINK="$APP/Contents/Helpers/PetalLink"
xcrun clang -target "$SWIFT_TARGET" -fobjc-arc -Wall -Werror -O2 "-DPETAL_LEAF=\"$SIGNER\"" \
  "$ROOT/Sources/PetalLink.m" -framework Foundation -framework Security -o "$LINK"
codesign --force --sign "$SIGNER" --identifier io.github.furinasd.elysia-atelier.petal-server "$LINK"
codesign --verify --strict "$LINK"
xcrun swiftc -target "$SWIFT_TARGET" -parse-as-library "$ROOT/Sources/ElysiaAtelier.swift" "$ROOT/Sources/VoicePack.swift" "$ROOT/Sources/Album.swift" \
  -o "$APP/Contents/MacOS/ElysiaAtelier" \
  -framework SwiftUI -framework AppKit -framework AVFoundation -framework WebKit -O
cp "$ROOT/Info.plist" "$APP/Contents/Info.plist"
# A private build may opt into a first style. Release builds never infer
# this from an account name, the device model or an installed desktop pet.
if [ "${ELYSIA_LOCAL_COMPANION:-}" = lively ] && [ "$BUILD_ONLY" = true ]; then
  /usr/libexec/PlistBuddy -c 'Add :AtelierInitialCompanion string lively' "$APP/Contents/Info.plist"
fi
# Only copy verified release assets, never imported audio or local working files.
resources="$APP/Contents/Resources"
mkdir -p "$resources/Engine/scripts" "$resources/Engine/assets"
# Runtime code has an explicit list separate from the checksummed artwork.
# Globbing *.json or *.js also picked up local settings and experiments.
while IFS= read -r file; do
  cp "$ROOT/$file" "$resources/$file"
done < "$ROOT/Engine/runtime.list"
while read -r digest file; do
  [[ "$file" = Engine/assets/* ]] || continue
  mkdir -p "$resources/$(dirname "$file")"
  cp "$ROOT/$file" "$resources/$file"
done < "$ROOT/assets.sha256"
cp "$ROOT/LICENSE" "$ROOT/THIRD_PARTY_NOTICES.md" "$ROOT/ASSET_MANIFEST.md" "$APP/Contents/Resources/"
build_icon() {
  local ICON_SOURCE="$1"
  rm -rf "$ICONSET"
  mkdir -p "$ICONSET"
  make_icon() {
    /usr/bin/sips -s format png -z "$1" "$1" "$ICON_SOURCE" --out "$ICONSET/$2" >/dev/null
  }
  make_icon 16 icon_16x16.png
  make_icon 32 icon_16x16@2x.png
  make_icon 32 icon_32x32.png
  make_icon 64 icon_32x32@2x.png
  make_icon 128 icon_128x128.png
  make_icon 256 icon_128x128@2x.png
  make_icon 256 icon_256x256.png
  make_icon 512 icon_256x256@2x.png
  make_icon 512 icon_512x512.png
  make_icon 1024 icon_512x512@2x.png
  /usr/bin/iconutil -c icns "$ICONSET" -o "$2/Contents/Resources/AppIcon.icns"
}
build_icon "$ICON_SOURCE" "$APP"
chmod +x "$APP/Contents/Resources/Engine/scripts/"*.sh
codesign --force --sign "$SIGNER" "$APP"
codesign --verify --deep --strict "$APP"

rm -rf "$LAUNCHER"
mkdir -p "$LAUNCHER/Contents/MacOS" "$LAUNCHER/Contents/Resources"
xcrun swiftc -target "$SWIFT_TARGET" -parse-as-library "$ROOT/Sources/LaunchThemedCodex.swift" \
  -o "$LAUNCHER/Contents/MacOS/LaunchThemedCodex" -framework AppKit -O
cp "$ROOT/LauncherInfo.plist" "$LAUNCHER/Contents/Info.plist"
mkdir -p "$LAUNCHER/Contents/Resources/scripts"
cp "$ROOT/Engine/scripts/"{show-atelier.sh,show-atelier.mjs,common-macos.sh,session-control.mjs} "$LAUNCHER/Contents/Resources/scripts/"
build_icon "$ROOT/Design/LauncherIcon.png" "$LAUNCHER"
codesign --force --sign "$SIGNER" "$LAUNCHER"
codesign --verify --strict "$LAUNCHER"

if [ "$BUILD_ONLY" = true ]; then
  printf '独立构建完成：\n%s\n%s\n' "$APP" "$LAUNCHER"
  exit 0
fi
check_upgrade_identity "$DEST" "$APP"
check_upgrade_identity "$LAUNCHER_DEST" "$LAUNCHER"
mkdir -p "$HOME/Applications"
rm -rf "$DEST"
cp -R "$APP" "$DEST"
codesign --verify --deep --strict "$DEST"
if ! diff -qr "$LAUNCHER" "$LAUNCHER_DEST" >/dev/null 2>&1; then
  rm -rf "$LAUNCHER_DEST"
  cp -R "$LAUNCHER" "$LAUNCHER_DEST"
fi
codesign --verify --strict "$LAUNCHER_DEST"
printf '已安装 花笺 v%s (build %s)\n%s\n%s\n' "$APP_VERSION" "$APP_BUILD" "$DEST" "$LAUNCHER_DEST"
