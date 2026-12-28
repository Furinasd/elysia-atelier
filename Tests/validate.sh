#!/bin/bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd -P)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd -P)"
RUN_BUILD="false"

while [ "$#" -gt 0 ]; do
  case "$1" in
    --build)
      RUN_BUILD="true"
      shift
      ;;
    --root)
      [ "$#" -ge 2 ] || { echo "Missing value for --root" >&2; exit 2; }
      REPO_ROOT="$(cd "$2" && pwd -P)"
      shift 2
      ;;
    -h|--help)
      echo "Usage: bash Tests/validate.sh [--build] [--root PATH]"
      exit 0
      ;;
    *)
      echo "Unknown argument: $1" >&2
      exit 2
      ;;
  esac
done

required_files=(
  "AGENTS.md"
  "PROJECT_STATUS.md"
  "Sources/Album.swift"
  "Engine/assets/album/index.html"
  "Engine/runtime.list"
  "Info.plist"
  "build-app.sh"
  "Engine/assets/theme.css"
  "Engine/assets/dream-skin.css"
  "Engine/assets/pet-overlay-bridge.js"
  "Engine/assets/renderer-inject.js"
  "Engine/scripts/injector.mjs"
)

for relative_path in "${required_files[@]}"; do
  [ -f "$REPO_ROOT/$relative_path" ] || {
    echo "Missing required project file: $relative_path" >&2
    exit 1
  }
done

NODE_BIN="$(command -v node || true)"
if [ -z "$NODE_BIN" ] && [ -x "/Applications/ChatGPT.app/Contents/Resources/cua_node/bin/node" ]; then
  NODE_BIN="/Applications/ChatGPT.app/Contents/Resources/cua_node/bin/node"
fi
[ -n "$NODE_BIN" ] || { echo "Node.js runtime not found" >&2; exit 1; }

"$NODE_BIN" --test "$REPO_ROOT/Tests/audio.mjs" "$REPO_ROOT/Tests/completion.mjs" "$REPO_ROOT/Tests/usage.mjs" "$REPO_ROOT/Tests/settings.mjs" "$REPO_ROOT/Tests/performance.mjs" "$REPO_ROOT/Tests/renderer.mjs"
cmp "$REPO_ROOT/Engine/assets/theme.css" "$REPO_ROOT/Engine/assets/dream-skin.css"
for file in "$REPO_ROOT"/Engine/assets/*.js "$REPO_ROOT"/Engine/assets/album/*.js "$REPO_ROOT"/Engine/scripts/*.mjs \
  "$REPO_ROOT"/Tests/Canary/*.mjs "$REPO_ROOT"/Tests/Album/*.{js,mjs}; do
  "$NODE_BIN" --check "$file"
done
python3 - "$REPO_ROOT" <<'PY'
import ast, json, pathlib, re, sys, wave
root = pathlib.Path(sys.argv[1])
for folder in ['Tests', 'Tests/Canary', 'Design/Audio']:
    for file in (root / folder).glob('*.py'):
        ast.parse(file.read_text(), filename=str(file))

effects = {f.stem for f in (root/'Engine/assets/elysia-v5').glob('*.wav')}
swift = (root/'Sources/VoicePack.swift').read_text().split('static let effects: Set<String> = [', 1)[1].split(']', 1)[0]
js = (root/'Engine/scripts/injector.mjs').read_text().split('const media = {', 1)[1].split('};', 1)[0]
assert len(effects) == 12
assert effects == set(re.findall(r'"(\w+)"', swift))
assert effects == set(re.findall(r'(\w+):"audio/wav"', js))
manifest = (root/'assets.sha256').read_text().splitlines()
runtime = (root/'Engine/runtime.list').read_text().splitlines()
assert runtime == sorted(set(runtime))
assert not set(runtime).intersection(line.split('  ',1)[1] for line in manifest)
for name in runtime:
    assert re.fullmatch(r'Engine/(?:LICENSE|NOTICE\.md|assets/[\w-]+(?:-theme\.json|\.js|\.css)|scripts/[\w-]+\.(?:mjs|sh))', name), name
    assert (root/name).is_file() and not (root/name).is_symlink(), name
assert effects == {pathlib.Path(line.split("  ",1)[1]).stem for line in manifest if "  Engine/assets/elysia-v5/" in line and line.endswith('.wav')}
album = (root/'Engine/assets/album/album.js').read_text()
seconds = json.loads(album.split('const effectSeconds=', 1)[1].split(';', 1)[0])
assert seconds.keys() == effects
for clip in sorted(effects):
    with wave.open(str(root / 'Engine/assets/elysia-v5' / (clip+'.wav'))) as sound:
        assert (sound.getnchannels(), sound.getsampwidth(), sound.getframerate()) == (2,2,44100), clip
        assert abs(sound.getnframes() - seconds[clip]*sound.getframerate()) <= 1, clip
        pcm = sound.readframes(sound.getnframes())
        assert len(pcm) == sound.getnframes()*4 and any(pcm), clip
        assert pcm[:4] == pcm[-4:] == bytes(4), clip
PY
for file in "$REPO_ROOT"/Engine/scripts/*.sh "$REPO_ROOT"/{build-app,setup-signing}.sh; do
  bash -n "$file"
done
(cd "$REPO_ROOT" && /usr/bin/shasum -a 256 -c assets.sha256 >/dev/null)
(
  cd "$REPO_ROOT"
  for file in Engine/assets/album/*; do
    grep -F "  $file" assets.sha256 >/dev/null || { echo "Missing album resource: $file" >&2; exit 1; }
  done
  "$NODE_BIN" --input-type=module <<'JS'
import assert from 'node:assert/strict';
import {defaults, validated, pictures, nightPictures, voices} from './Engine/scripts/elysia-settings.mjs';
import {existsSync} from 'node:fs';
const {greetClip, finishClip, homePic, dotPic, companionship, companionPaused, ...legacy} = defaults;
assert.deepEqual(validated(legacy), defaults);
assert.equal(new Set(voices).size, 16);
assert.equal(new Set(pictures).size, 7);
for (const pic of pictures) {
  assert.equal(validated({...legacy, pic}).pic, pic);
  assert.deepEqual(validated({...legacy, homePic:pic, dotPic:pic}), {...defaults, homePic:pic, dotPic:pic});
  for (const id of new Set([pic, nightPictures[pic] ?? pic])) {
    assert.ok(existsSync('Engine/assets/theme-art/elysia-v5-' + id + '.png'), id);
  }
}
for (const id of voices) {
  const result = validated({...legacy, greetClip:id, finishClip:id});
  assert.equal(result.greetClip, id);
  assert.equal(result.finishClip, id);
}
for (const patch of [{pic:'../cat'}, {homePic:'billet'}, {dotPic:'../cat'}, {mode:'blue'}, {volume:-1}, {volume:1.1},
                     {greetClip:'no-file'}, {finishClip:'../test'}, {motion:4}, {companionship:'unknown'}, {companionPaused:'yes'}]) {
  assert.throws(() => validated({...legacy, ...patch}));
}
JS
)
if /usr/bin/grep -F '.group\\\\/' "$REPO_ROOT/Engine/assets/renderer-inject.js" >/dev/null; then
  echo "Renderer contains a double-escaped slash class selector that will fail in querySelector." >&2
  exit 1
fi
if /usr/bin/grep -F 'const createPetCompanion' "$REPO_ROOT/Engine/assets/renderer-inject.js" >/dev/null; then
  echo "Renderer must not create a visible page pet; use the official avatar overlay only." >&2
  exit 1
fi
/usr/bin/grep -F 'initialRoute !== "/avatar-overlay" || !officialMascot' \
  "$REPO_ROOT/Engine/assets/pet-overlay-bridge.js" >/dev/null || {
  echo "Pet overlay bridge is missing the exact route and native mascot guard." >&2
  exit 1
}
/usr/bin/grep -F 'pagePetCompanionPresent' "$REPO_ROOT/Engine/scripts/injector.mjs" >/dev/null || {
  echo "Runtime verifier must reject visible page companions." >&2
  exit 1
}
/usr/bin/grep -F 'result.curatedCardCount === 0' "$REPO_ROOT/Engine/scripts/injector.mjs" >/dev/null || {
  echo "Runtime verifier must reject legacy curated-card overlays." >&2
  exit 1
}
/usr/bin/grep -F 'result.exactOfficialOverlay && result.nativeMascotPresent' \
  "$REPO_ROOT/Engine/scripts/injector.mjs" >/dev/null || {
  echo "Runtime verifier must require the exact official pet overlay and native mascot." >&2
  exit 1
}
/usr/bin/grep -F 'result.dockVisibleAfterMascotHover && result.dockPointerEvents' \
  "$REPO_ROOT/Engine/scripts/injector.mjs" >/dev/null || {
  echo "Runtime verifier must exercise the official pet hover action dock." >&2
  exit 1
}
/usr/bin/grep -F 'result.petOverlayActionBridgePresent && result.petOverlayTalkTest?.pass' \
  "$REPO_ROOT/Engine/scripts/injector.mjs" >/dev/null || {
  echo "Runtime verifier must exercise the pet-to-composer talk bridge." >&2
  exit 1
}
# The broker now owns inherited anonymous descriptors for the official child.
"$NODE_BIN" --check "$REPO_ROOT/Engine/scripts/cdp-pipe.mjs"
"$NODE_BIN" --check "$REPO_ROOT/Engine/scripts/session-control.mjs"
/usr/bin/grep -F -- 'spawn(helper, ["--launch", executable]' "$REPO_ROOT/Engine/scripts/cdp-pipe.mjs" >/dev/null
/usr/bin/grep -F -- '--remote-debugging-pipe' "$REPO_ROOT/Sources/CodexProcess.m" >/dev/null
/usr/bin/grep -F 'responsibility_spawnattrs_setdisclaim(&attributes, 1)' "$REPO_ROOT/Sources/CodexProcess.m" >/dev/null
/usr/bin/grep -F -- '"$NODE" --disable-sigusr1 "$INJECTOR" --pipe-owner' "$REPO_ROOT/Engine/scripts/start-private-theme.sh" >/dev/null
if /usr/bin/grep -E -- '^[[:space:]]*--remote-debugging-port|--remote-debugging-address=|ws://127\.0\.0\.1|http://127\.0\.0\.1' "$REPO_ROOT"/Engine/scripts/* "$REPO_ROOT/Sources/CodexProcess.m"; then
  echo "The release engine must use a private pipe for debugging." >&2
  exit 1
fi
/usr/bin/grep -F 'Prepare the complete replacement asset set before touching the active' \
  "$REPO_ROOT/Engine/assets/renderer-inject.js" >/dev/null || {
  echo "Renderer must prepare replacement assets before releasing the active theme." >&2
  exit 1
}
/usr/bin/grep -F 'main[data-app-shell-main-surface]' \
  "$REPO_ROOT/Engine/assets/renderer-inject.js" >/dev/null || {
  echo "Renderer must support the Codex 26.727 semantic main-surface contract." >&2
  exit 1
}
/usr/bin/grep -F 'aria-label="撰写器模式"' \
  "$REPO_ROOT/Engine/assets/renderer-inject.js" >/dev/null || {
  echo "Renderer must support the localized Codex 26.727 composer-mode group." >&2
  exit 1
}
/usr/bin/grep -F '本地项目不支持聊天' \
  "$REPO_ROOT/Engine/assets/renderer-inject.js" >/dev/null || {
  echo "Renderer must safely dismiss the localized local-project chat conflict." >&2
  exit 1
}
/usr/bin/grep -F '[data-composer-surface-variant][data-composer-layout]:has(' \
  "$REPO_ROOT/Engine/assets/renderer-inject.js" >/dev/null || {
  echo "Renderer must support the Codex 26.803 semantic Composer surface contract." >&2
  exit 1
}
/usr/bin/grep -F '[data-codex-composer="true"][contenteditable="true"]' \
  "$REPO_ROOT/Engine/assets/renderer-inject.js" >/dev/null || {
  echo "Renderer must support the Codex 26.803 semantic Composer editor contract." >&2
  exit 1
}
/usr/bin/grep -F "composerNode?.closest('[data-thread-scroll-footer=\"true\"], .sticky.bottom-0')" \
  "$REPO_ROOT/Engine/scripts/injector.mjs" >/dev/null || {
  echo "Runtime verifier must support the Codex 26.803 sticky thread footer contract." >&2
  exit 1
}
/usr/bin/grep -F 'if (lastKnownProductMode) return lastKnownProductMode;' \
  "$REPO_ROOT/Engine/assets/renderer-inject.js" >/dev/null || {
  echo "Renderer must preserve the last product identity while the sidebar is collapsed." >&2
  exit 1
}
/usr/bin/grep -F "const taskComposerExpected = result.threadRoute" \
  "$REPO_ROOT/Engine/scripts/injector.mjs" >/dev/null || {
  echo "Runtime verifier must distinguish thread pages from other shell routes." >&2
  exit 1
}
/usr/bin/grep -F "result.productMode !== 'codex' || !result.homeRoute" \
  "$REPO_ROOT/Engine/scripts/injector.mjs" >/dev/null || {
  echo "Runtime verifier must apply Codex capability-card checks only on the home route." >&2
  exit 1
}
/usr/bin/grep -F 'updateUI(true);' \
  "$REPO_ROOT/Engine/assets/pet-overlay-bridge.js" >/dev/null || {
  echo "Pet overlay user interactions must flush layout without a throttled animation frame." >&2
  exit 1
}
/usr/bin/grep -F '["once", "apply", "verify"].includes(options.mode)' \
  "$REPO_ROOT/Engine/scripts/injector.mjs" >/dev/null || {
  echo "Repeated verification must start from a freshly idempotent pet bridge." >&2
  exit 1
}
bash -n \
  "$REPO_ROOT/build-app.sh" \
  "$REPO_ROOT/Engine/scripts/common-macos.sh" \
  "$REPO_ROOT/Engine/scripts/start-private-theme.sh" \
  "$REPO_ROOT/Engine/scripts/refresh-private-theme.sh" \
  "$REPO_ROOT/Engine/scripts/pause-private-theme.sh"
plutil -lint "$REPO_ROOT/Info.plist" >/dev/null
for preset in elysia-origin firefly-maid-garden; do
  file="$REPO_ROOT/Engine/assets/$preset-theme.json"
  image="$(plutil -extract image raw -o - "$file")"
  test -s "$REPO_ROOT/Engine/assets/theme-art/$image"
  grep -F "artwork: \"$image\"" "$REPO_ROOT/Sources/ElysiaAtelier.swift" >/dev/null
done
VALIDATION_DIR="$(mktemp -d "${TMPDIR:-/tmp}/atelier-validate.XXXXXX")"
cleanup_validation_dir() {
  rm -rf "$VALIDATION_DIR"
}
trap cleanup_validation_dir EXIT
cp "$REPO_ROOT/Engine/assets/elysia-origin-theme.json" "$VALIDATION_DIR/theme.json"
cp "$REPO_ROOT/Engine/assets/theme-art/elysia-v5-back.png" "$VALIDATION_DIR/elysia-v5-back.png"
"$NODE_BIN" "$REPO_ROOT/Engine/scripts/injector.mjs" \
  --check-payload \
  --theme-dir "$VALIDATION_DIR" >/dev/null

if [ "$RUN_BUILD" = "true" ]; then
  "$REPO_ROOT/build-app.sh"
  codesign --verify --deep --strict "$REPO_ROOT/Build/花笺.app"
  codesign --verify --deep --strict "$HOME/Applications/花笺.app"
  codesign --verify --deep --strict "$HOME/Applications/花笺 Codex.app"
  codesign --verify --deep --strict "/Applications/ChatGPT.app"
fi

echo "花笺静态验收通过。"
if [ "$RUN_BUILD" = "true" ]; then
  echo "构建、安装与签名验收通过。"
fi
