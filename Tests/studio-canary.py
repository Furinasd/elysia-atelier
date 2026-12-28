"""A muted native AppKit/WebKit test. Never launches Codex or uses production settings."""
import argparse
import pathlib
import platform
import plistlib
import shutil
import subprocess
import tempfile

root = pathlib.Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--app", type=pathlib.Path, default=root / "Build/花笺.app")
parser.add_argument("--out", type=pathlib.Path, required=True, help="New artifact directory")
parser.add_argument("--voice-root", type=pathlib.Path, help="Optional read-only copy of v1 or v2 packs")
parser.add_argument("--settings-copy", action="append", default=[], type=pathlib.Path, help="Optional read-only 5.x snapshot directories")
parser.add_argument("--compile-only", action="store_true")
mode = parser.add_mutually_exclusive_group()
mode.add_argument("--model-only", action="store_true", help="No windows or focus changes")
mode.add_argument("--offscreen", action="store_true", help="Also check the WKWebView bridge without showing a window")
args = parser.parse_args()
app = args.app.resolve()
subprocess.run(["codesign", "--verify", "--strict", "--deep", app], check=True)
with (app / "Contents/Info.plist").open("rb") as source:
    metadata = plistlib.load(source)
assert metadata["CFBundleShortVersionString"].startswith("6.")
assert metadata.get("AtelierInitialCompanion") in (None, "lively")


def copy_source(temporary, name, edits):
    contents = (root / "Sources" / name).read_text()
    for key, value in edits:
        assert contents.count(key) == 1, key
        contents = contents.replace(key, value)
    (temporary / name).write_text(contents)
    return temporary / name


with tempfile.TemporaryDirectory(prefix="atelier-studio-", dir="/private/tmp") as temp:
    work = pathlib.Path(temp)
    test_app = work / "Canary.app"
    contents = test_app / "Contents"
    resources = contents / "Resources"
    code = contents / "MacOS/Canary"
    code.parent.mkdir(parents=True)
    assets = app / "Contents/Resources/Engine/assets"
    # Signed assets only. No real engine, helpers, launch handlers or pet socket.
    shutil.copytree(assets, resources / "Engine/assets")
    scripts = resources / "Engine/scripts"
    scripts.mkdir()
    log = work / "launches"
    log.touch()
    (scripts / "start-private-theme.sh").write_text(
        '#!/bin/bash\nprintf "%s\\n" "$@" >> "' + str(log) + '"\n'
    )
    metadata.update(CFBundleExecutable="Canary", CFBundleName="Atelier Canary",
                    CFBundleIdentifier="local.canary.elysia.studio")
    for key in ["CFBundleURLTypes", "CFBundleIconFile", "CFBundleDocumentTypes"]:
        metadata.pop(key, None)
    (contents / "Info.plist").write_bytes(plistlib.dumps(metadata))
    # In the disposable copy, stub the running client, mute every player
    # and start the advanced pane on sound so the sampler can be inspected.
    # Swift, the actual bridge and JS still make decisions.
    model = copy_source(work, "ElysiaAtelier.swift", [
        ("@main\n", ""),
        ("@State private var section = StudioSection.art", "@State private var section = StudioSection.sound"),
        ("            NSApp?.activate()\n            return\n        }\n        requestedLaunch = false", "            return\n        }\n        requestedLaunch = false"),
        ('private var hasClient: Bool {\n        !NSRunningApplication.runningApplications(withBundleIdentifier: "com.openai.codex").isEmpty\n    }',
         'var hasClient = false\n    var previewed: [String] = []'),
        ('NSRunningApplication.runningApplications(withBundleIdentifier: "com.openai.codex").first?.activate()', 'return'),
        ('player.volume = Float(options.volume) * gain', 'player.volume = 0\n            previewed.append(filename)'),
        ('sample.player.volume = Float(options.volume) * sample.gain', 'sample.player.volume = 0'),
        ('cue?.volume = Float(options.volume)', 'cue?.volume = 0'),
        ('pageCue?.volume = Float(options.volume) * (sample?.player.isPlaying == true ? 0.42 : 1)', 'pageCue?.volume = 0')
    ])
    launcher = copy_source(work, "LaunchThemedCodex.swift", [("@main\n", "")])
    target = platform.machine() + "-apple-macosx" + metadata["LSMinimumSystemVersion"]
    # The system Python shim can export the standalone tools SDK even when
    # xcrun resolves Swift in Xcode. Use that Swift toolchain's platform SDK.
    sdk = subprocess.check_output(["xcrun", "--sdk", "macosx", "--show-sdk-path"], text=True).strip()
    subprocess.run(["xcrun", "swiftc", "-sdk", sdk, "-target", target, "-parse-as-library", model, launcher,
                    root / "Sources/Album.swift", root / "Sources/VoicePack.swift",
                    root / "Tests/StudioCanary.swift", "-o", code], check=True, cwd=work)
    subprocess.run(["codesign", "--force", "--sign", "-", test_app], check=True)
    subprocess.run(["codesign", "--verify", "--strict", test_app], check=True)
    if not args.compile_only:
        out = args.out.resolve()
        out.mkdir(mode=0o700, parents=True, exist_ok=False)
        for index, snapshot in enumerate(args.settings_copy):
            folder = work / ("snapshot-" + str(index))
            folder.mkdir()
            for name in ["elysia5.json", "album.json", "preferences.json", "star-imprints.json"]:
                src = snapshot.resolve() / name
                if src.is_file() and not src.is_symlink():
                    shutil.copyfile(src, folder / name)
        if args.voice_root:
            for name in ("voices-v1", "voices-v2"):
                src = args.voice_root.resolve() / name
                if src.is_dir():
                    shutil.copytree(src, work / name)
        stage = "model" if args.model_only else "offscreen" if args.offscreen else "all"
        subprocess.run([code, out, stage], check=True, cwd=work, timeout=120)
