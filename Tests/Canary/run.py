#!/usr/bin/env python3
"""A local-only, muted, disposable Codex window for manual and unattended tests.
Usage: python3 run.py B --app /path/to/花笺.app --repo /path/to/elysia-atelier --case smoke
"""
import argparse
import contextlib
import errno
import hashlib
import json
import os
from pathlib import Path
import plistlib
import re
import shutil
import signal
import subprocess as sp
import sys
import tempfile
import time
from seed import initialize, isolated, populate, RES

ROOT = Path(__file__).resolve().parent
CLIENT = RES.parents[1]
EXE = CLIENT/'Contents/MacOS/ChatGPT'
NODE = RES/'cua_node/bin/node'
OFFICIAL='anchor apple generic and certificate leaf[subject.OU] = "2DC432GLL2" and identifier "com.openai.codex"'
ATELIER='io.github.furinasd.elysia-atelier'

def plist(app):
    return plistlib.loads((app/'Contents/Info.plist').read_bytes())

def check(app, req=None):
    args=['/usr/bin/codesign','--verify','--strict','--deep']
    if req:args.append('-R='+req)
    sp.run([*args,app],check=True)

def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()

def verify(args):
    if not args.app.is_absolute() or not args.repo.is_absolute():
        raise ValueError('Use absolute paths for --app and --repo.')
    check(CLIENT,OFFICIAL)
    assert NODE.is_file() and EXE.is_file()
    check(args.app)
    info=plist(args.app)
    assert info['CFBundleIdentifier']==ATELIER
    version,build=info['CFBundleShortVersionString'],info['CFBundleVersion']
    expected=('5.3.0','70') if args.group in ('A','B') else ('6.0.0','71')
    if (version,build)!=expected:raise ValueError(f'Expected {expected!r}; got {version} ({build})')
    return dict(group=args.group,version=version,build=build,official=plist(CLIENT)['CFBundleShortVersionString'])

def copy_theme(args,base,metadata):
    build=args.app/'Contents'
    engine=base/'Resources/Engine'
    helpers=base/'Helpers'
    helpers.mkdir(mode=0o700)
    src=build/'Resources/Engine'
    assert not any(f.is_symlink() for f in src.rglob('*'))
    shutil.copytree(src,engine)
    files=[(f.relative_to(engine).as_posix(),sha(f)) for f in sorted(engine.rglob('*')) if f.is_file()]
    assert all(sha(src/n)==h for n,h in files)
    metadata['engine']=hashlib.sha256(json.dumps(files,ensure_ascii=True).encode()).hexdigest()
    metadata['css']=sha(engine/'assets/theme.css')
    assert metadata['css']==sha(engine/'assets/dream-skin.css')
    if args.group=='D':
        renderer=engine/'assets/renderer-inject.js'
        old=renderer.read_text()
        anchor='performanceModeActive = performanceModeActive ? remain : enter;'
        assert old.count(anchor)==1
        renderer.write_text(old.replace(anchor,'performanceModeActive = false; // Only in this disposable D window.'))
        metadata['testOverride']='group D, long page visual budget only'
    if args.group!='A':
        pet=build/'Helpers/PetalLink'
        check(pet)
        shutil.copy2(pet,helpers/'PetalLink')
        check(helpers/'PetalLink')
    state=base/'home/Library/Application Support/ElysiaAtelier'
    theme=state/'theme'
    theme.mkdir(parents=True,mode=0o700)
    for name in ['elysia-v5-back.png','firefly-maid-garden-home-v2.mp4','firefly-maid-garden-hero-v1.png']:
        shutil.copyfile(engine/'assets/theme-art'/name,theme/name)
    shutil.copyfile(engine/'assets/elysia-origin-theme.json',theme/'theme.json')
    (theme/'task-portrait.json').write_text('33')
    prefs=dict(day='blush',mode='day',pic='back',homePic='auto',dotPic='auto',motion=2,
               voice=True,style=0,effects=True,volume=.75,greet=True,finish=True,petals=True,
               reward=True,stamp=True,greetClip='auto',finishClip='auto')
    if args.group in ('C','D'):prefs.update(companionship=args.style,companionPaused=False)
    (state/'elysia5.json').write_text(json.dumps(prefs))
    metadata['prefs']=prefs
    metadata['sounds']={str(f.stat().st_size):f.stem for f in (engine/'assets/elysia-v5').glob('*.wav')}
    assert len(metadata['sounds'])==len(list((engine/'assets/elysia-v5').glob('*.wav'))), 'Ambiguous audio size'
    metadata['voiceFiles']=0
    if args.voices:
        assert args.voices.is_absolute() and not args.voices.is_symlink() and args.voices.name in ('voices-v1','voices-v2')
        dest=state/args.voices.name
        dest.mkdir(mode=0o700)
        names=set('welcome finish short ok morning day here found hi mhm praise giggle rely rest ears miss'.split())
        for f in args.voices.iterdir():
            if f.is_symlink() or not f.is_file() or f.stem not in names or f.suffix not in ('.mp3','.wav'):continue
            if not 0<f.stat().st_size<2097152:raise ValueError('Unexpected voice size')
            shutil.copyfile(f,dest/f.name)
            assert str(f.stat().st_size) not in metadata['sounds'], 'Ambiguous audio size'
            metadata['sounds'][str(f.stat().st_size)]='voice:'+f.stem
            metadata['voiceFiles']+=1
        if args.voices.name=='voices-v2':assert metadata['voiceFiles']==16

def build_helper(args,base):
    src=(args.repo/'Sources/CodexProcess.m').read_text()
    src=src[:src.index('static int requestQuit')]+src[src.index('static int launchClient'):]
    src=src.replace('        if (!strcmp(argv[1], "--restart-existing")) return requestQuit(path);','')
    assert 'requestQuit' not in src and 'terminate]' not in src and '--restart-existing' not in src
    anchor='"--remote-debugging-pipe", NULL'
    assert src.count('    // Preserve the PID')==1
    assert src.count(anchor)==1 and re.fullmatch('/private/tmp/canary60-[a-z0-9_-]+',str(base))
    src=src.replace(anchor,f'"--remote-debugging-pipe", "--user-data-dir={base}/profile", "--mute-audio", "--disable-background-networking", "--disable-component-update", "--disable-sync", NULL')
    guards='\n'.join(f'    if (!getenv("{key}") || strcmp(getenv("{key}"),"{v}")) return 5;'
        for key,v in isolated(base).items() if key in ['HOME','CODEX_HOME','CODEX_ELECTRON_USER_DATA_PATH'])
    src=src.replace('    // Preserve the PID',guards+'\n    // Preserve the PID')
    file=base/'Isolated.m'
    file.write_text(src)
    helper=base/'Helpers/CodexProcess'
    sp.run(['/usr/bin/xcrun','clang','-Wall','-Werror','-mmacosx-version-min=14.0','-fobjc-arc','-framework','AppKit','-framework','Security',file,'-o',helper],check=True,env=dict(isolated(base),CLANG_MODULE_CACHE_PATH=str(base/"modules")))
    sp.run([helper,'--check',EXE],check=True)
    sp.run(['/usr/bin/xcrun','clang','-Wall','-Werror','-fobjc-arc','-O1','-framework','AppKit',
            '-framework','CoreGraphics',ROOT/'Sample.m','-o',base/'Helpers/Sample'],
           check=True,env=dict(isolated(base),CLANG_MODULE_CACHE_PATH=str(base/'modules')))

def run_session(base,report,cases):
    status=sp.call([base/'Helpers/Sample'],env=isolated(base))
    if status:
        reason={77:'screen locked',78:'display sleeping',79:'display unavailable'}.get(status,'screen check failed')
        (report/'results.jsonl').write_text(json.dumps(dict(name='skipped',body=dict(reason=reason)))+'\n')
        print('Skipped, no client opened:',reason,flush=True)
        return status
    # Forward a terminal stop to Node. Its finally block closes only its own
    # verified child before canary_home tears down the isolated profile.
    proc=sp.Popen([NODE,'--disable-sigusr1',ROOT/'session.mjs',base,report,*cases],
                  cwd=base/'Canary',env=isolated(base))
    def stop(signum,frame):
        if proc.poll() is None:proc.send_signal(signum)
    old={s:signal.signal(s,stop) for s in (signal.SIGTERM,signal.SIGINT)}
    try:return proc.wait()
    finally:
        for s,handler in old.items():signal.signal(s,handler)

@contextlib.contextmanager
def canary_home():
    # A terminated plug-in helper can finish its last write while the client
    # is closing. Retry only ENOTEMPTY and only on the same disposable folder.
    base=Path(tempfile.mkdtemp(prefix='canary60-',dir='/private/tmp'))
    identity=base.lstat()
    # During seed/build there is no Node child to forward termination to.
    # Unwind through subprocess.run's cleanup if the desktop becomes busy.
    def interrupted(signum,frame):
        raise SystemExit(128+signum)
    previous=signal.signal(signal.SIGTERM,interrupted)
    try:
        yield base
    finally:
        signal.signal(signal.SIGTERM,previous)
        for attempt in range(4):
            if not os.path.samestat(identity,base.lstat()):
                raise RuntimeError('Temporary Canary directory replaced')
            try:
                shutil.rmtree(base)
                break
            except OSError as error:
                if error.errno!=errno.ENOTEMPTY or attempt==3:raise
                time.sleep(.25*(attempt+1))

def main():
    if not __debug__:raise RuntimeError('This test suite requires enabled assertions')
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('group',choices='ABCD')
    p.add_argument('--app',required=True,type=Path)
    p.add_argument('--repo',required=True,type=Path)
    p.add_argument('--voices',type=Path,help='Optional isolated copy of voices-v1 or voices-v2')
    p.add_argument("--dry-run",action="store_true")
    p.add_argument("--local-turns",action="store_true",
                   help="Opt into synthetic model replies over a private ephemeral loopback server")
    p.add_argument('--style',choices=['daily','lively','gentle'],default='lively')
    p.add_argument('--out',type=Path,help='Local output folder, defaults to the ignored outputs directory')
    p.add_argument('--case',action='append',default=[],help='Module name or absolute .mjs test path. Repeatable. Default interactive.')
    args=p.parse_args()
    os.umask(0o077)
    if args.local_turns and (args.dry_run or args.group not in ("B","C") or
                             any(case in ("performance", "quick") for case in args.case)):
        raise ValueError("Use --local-turns only for separate B/C functional checks")
    metadata=verify(args)
    metadata["localTurns"]=args.local_turns
    if args.out is None:args.out=args.repo/'outputs/Canary'
    with canary_home() as base:
        initialize(base)
        copy_theme(args,base,metadata)
        build_helper(args,base)
        populate(base)
        (base/'metadata.json').write_text(json.dumps(metadata))
        if args.dry_run:
            status=sp.call([base/'Helpers/Sample'],env=isolated(base))
            print('Dry run completed. Screen check',status,'No client opened.',flush=True)
            return 0
        args.out.mkdir(parents=True,exist_ok=True)
        report=Path(tempfile.mkdtemp(dir=args.out,prefix=args.group+'-')).resolve()
        print('Report',report,flush=True)
        if args.local_turns:
            from fixture_model import offline
            with offline(base) as calls:
                status = run_session(base,report,args.case)
            print("Local fixture requests",len(calls))
            return status
        return run_session(base,report,args.case)

if __name__=='__main__':sys.exit(main())
