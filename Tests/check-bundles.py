#!/usr/bin/env python3
"""Read-only verification of an independent build or unpacked pair, including its exact resource set."""
import argparse
import hashlib
import plistlib
import subprocess
from pathlib import Path

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("directory", type=Path, nargs="?", default=root / "Build")
parser.add_argument("--initial-lively", action="store_true", help="Check an explicitly opted-in, private build")
args = parser.parse_args()


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def require(condition, detail):
    if not condition:
        raise SystemExit(str(detail))


def verify(path):
    subprocess.run(["/usr/bin/codesign", "--verify", "--strict", "--deep", path], check=True)


runtime = (root / "Engine/runtime.list").read_text().splitlines()
assets = {}
for line in (root / "assets.sha256").read_text().splitlines():
    digest, name = line.split("  ", 1)
    require(sha(root / name) == digest, name + " differs from assets.sha256")
    if name.startswith("Engine/"):
        assets[name] = digest

engine = {**assets, **{name: sha(root / name) for name in runtime}}
require(len(engine) == len(assets) + len(runtime), "Duplicate engine path")
require(sum(name.endswith(".wav") for name in engine) == 12, "Twelve effects expected")
require(not any(name.endswith((".mp3", ".m4a", ".pem", ".key", ".p12")) for name in engine),
        "Personal audio or keys in engine list")
launcher = ["show-atelier.mjs", "show-atelier.sh", "session-control.mjs", "common-macos.sh"]
titles = ["LICENSE", "THIRD_PARTY_NOTICES.md", "ASSET_MANIFEST.md"]
version = None
for app, info, studio in [("花笺.app", "Info.plist", True), ("花笺 Codex.app", "LauncherInfo.plist", False)]:
    folder = args.directory / app
    verify(folder)
    contents = folder / "Contents"
    metadata = plistlib.loads((contents / "Info.plist").read_bytes())
    expected = plistlib.loads((root / info).read_bytes())
    require("AtelierInitialCompanion" not in expected, "Distribution plist contains private default")
    if studio and args.initial_lively:
        expected["AtelierInitialCompanion"] = "lively"
    require(metadata == expected, "Unexpected metadata in " + app)
    current = (metadata["CFBundleShortVersionString"], metadata["CFBundleVersion"])
    require(version is None or version == current, "Studio / launcher version mismatch")
    version = current
    binaries = ["MacOS/" + metadata["CFBundleExecutable"]]
    if studio:
        for helper in ["Helpers/PetalLink", "Helpers/CodexProcess"]:
            verify(contents / helper)
            binaries.append(helper)
        resources = {**engine, **{name: sha(root / name) for name in titles}}
    else:
        resources = {"scripts/" + name: engine["Engine/scripts/" + name] for name in launcher}
    expected_files = set(binaries + ["_CodeSignature/CodeResources", "Info.plist", "Resources/AppIcon.icns"])
    for name, digest in resources.items():
        path = "Resources/" + name
        require(sha(contents / path) == digest, "Unexpected resource content in " + path)
        expected_files.add(path)
    files = set()
    for path in folder.rglob("*"):
        require(not path.is_symlink(), "Unexpected symbolic link " + str(path))
        if not path.is_dir():
            files.add(path.relative_to(contents).as_posix())
    require(files == expected_files, (app, "Unexpected or missing files", sorted(files ^ expected_files)))
    print("PASS", app, *current, len(files), "verified files")
print("PASS", "personal lively style" if args.initial_lively else "public invitation", len(engine), "engine files")
