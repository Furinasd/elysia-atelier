"""Verify an isolated, reversible 5.3 ↔ 6.0 swap. No installation or process control."""
from argparse import ArgumentParser
import ctypes
from hashlib import sha256
import json
import os
from pathlib import Path
import plistlib
import re
import shutil
from subprocess import run
from tempfile import TemporaryDirectory

parser = ArgumentParser(description=__doc__)
parser.add_argument("--snapshot", type=Path, required=True, help="Backup with apps/, settings/ and SHA256SUMS")
parser.add_argument("--candidate", type=Path, required=True, help="Directory containing both 6.0 applications")
parser.add_argument("--out", type=Path, required=True, help="New empty destination for the recovered copy")
args = parser.parse_args()
if not __debug__:
    raise RuntimeError("Run the rehearsal with assertions enabled")
os.umask(0o077)
before = args.snapshot.resolve()
candidate = args.candidate.resolve()
dest = args.out.resolve()
studio = "io.github.furinasd.elysia-atelier"
names = {"花笺.app": studio, "花笺 Codex.app": studio + ".launcher"}
prefs = {"album.json", "preferences.json", "elysia5.json", "star-imprints.json", "voices-v1", "voices-v2", "theme"}
lib = ctypes.CDLL(None, use_errno=True)


def tree(directory):
    assert directory.is_dir() and not directory.is_symlink()
    paths = sorted(directory.rglob("*"))
    assert all(not f.is_symlink() and (f.is_file() or f.is_dir()) for f in paths)
    return {f.relative_to(directory).as_posix(): sha256(f.read_bytes()).hexdigest() for f in paths if f.is_file()}


def match(directory):
    result = {}
    for part in ["apps", "settings"]:
        result.update({part + "/" + name: digest for name, digest in tree(directory / part).items()})
    return result


def verify(location, version):
    assert set(item.name for item in location.iterdir() if item.name.endswith(".app")) == set(names)
    for name, identifier in names.items():
        app = location / name
        assert not app.is_symlink()
        info = plistlib.loads((app / "Contents/Info.plist").read_bytes())
        assert (info["CFBundleIdentifier"], info["CFBundleShortVersionString"], info["CFBundleVersion"]) == (
            identifier, version, "71" if version == "6.0.0" else "70")
        base = before / "apps" / name
        detail = run(["codesign", "-d", "-r-", base], check=True, text=True, capture_output=True)
        rule = re.search(r"^#?\s*designated => (.+)$", detail.stderr + detail.stdout, re.M)
        assert rule and identifier in rule[1]
        run(["codesign", "--verify", "--deep", "--strict", "-R=" + rule[1], app], check=True)
    for helper in ["PetalLink", "CodexProcess"]:
        run(["codesign", "--verify", "--strict", location / "花笺.app/Contents/Helpers" / helper], check=True)


def exchange(left, right):
    assert dest in left.parents and dest in right.parents
    assert left.exists() and right.exists() and not left.is_symlink() and not right.is_symlink()
    assert left.is_dir() == right.is_dir()
    if lib.renamex_np(os.fsencode(left), os.fsencode(right), 2):  # macOS RENAME_SWAP
        err = ctypes.get_errno()
        raise OSError(err, os.strerror(err))


class InterruptedSwap(Exception):
    pass


def restore(stage, interrupt_after=None):
    done = []
    try:
        for directory, items in (("apps", names), ("settings", sorted(prefs))):
            for name in items:
                pair = stage / directory / name, dest / directory / name
                exchange(*pair)
                done.append(pair)
                if len(done) == interrupt_after:
                    raise InterruptedSwap()
        verify(dest / "apps", "5.3.0")
        assert match(dest) == manifest
    except BaseException:
        for pair in reversed(done):
            exchange(*pair)
        raise


assert not dest.exists() and not args.out.is_symlink()
assert before not in dest.parents and candidate not in dest.parents
manifest = {}
for line in (before / "SHA256SUMS").read_text().splitlines():
    digest, name = line.split("  ", 1)
    assert name not in manifest
    manifest[name] = digest
assert {p.name for p in (before / "settings").iterdir()} == prefs
assert match(before) == manifest
verify(before / "apps", "5.3.0")
verify(candidate, "6.0.0")
dest.mkdir(parents=True, exist_ok=False)
for name in names:
    shutil.copytree(candidate / name, dest / "apps" / name)
shutil.copytree(before / "settings", dest / "settings")
options = dest / "settings/elysia5.json"
draft = json.loads(options.read_text())
draft.update(companionship="lively", companionPaused=True, volume=0.17, homePic="cat")
options.write_text(json.dumps(draft))
verify(dest / "apps", "6.0.0")
initial = match(dest)
assert initial != manifest

with TemporaryDirectory(dir=dest, prefix="staged-") as tmp:
    staged = Path(tmp)
    for part in ["apps", "settings"]:
        shutil.copytree(before / part, staged / part)
    assert match(staged) == manifest
    for boundary in [1, 4]:
        try:
            restore(staged, boundary)
            raise AssertionError("interruption was not detected")
        except InterruptedSwap:
            assert initial == match(dest) and match(staged) == manifest
            verify(dest / "apps", "6.0.0")
            print("Interrupted after", boundary, "exchanges. Both copies intact.")
    restore(staged)
    assert match(staged) == initial
verify(dest / "apps", "5.3.0")
assert match(before) == manifest == match(dest)
shutil.copyfile(before / "SHA256SUMS", dest / "SHA256SUMS")
print("Restored 5.3.0 (70). Both applications, helpers and", len(manifest), "file digests verified.")
