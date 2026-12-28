"""Populate an empty local CODEX_HOME over the shipped app-server stdio.
Only synthetic [Canary] examples. No turn/start or account RPC is sent.
"""
import json
import os
from pathlib import Path
import subprocess
import sys

RES=Path('/Applications/ChatGPT.app/Contents/Resources')
CLI=RES/'codex-cli/CodexCLI.app/Contents/MacOS/codex'

def isolated(base):
    home = base/'home'
    return dict(HOME=str(home), CFFIXED_USER_HOME=str(home), CODEX_HOME=str(home/'.codex'),
                CODEX_ELECTRON_USER_DATA_PATH=str(base/'profile'),
                PATH='/usr/bin:/bin:/usr/sbin:/sbin', LANG='en_US.UTF-8',
                TMPDIR=str(base/'tmp')+'/')

def initialize(base):
    for folder in ('home/.codex','profile','tmp','Canary'):
        (base/folder).mkdir(parents=True,exist_ok=True)
    home=base/'home/.codex'
    (home/'config.toml').write_text('''model_provider = "canary"
model = "local"
cli_auth_credentials_store = "file"
check_for_update_on_startup = false
[model_providers.canary]
name = "Canary offline"
base_url = "http://127.0.0.1:0/v1"
wire_api = "responses"
requires_openai_auth = false
[analytics]
enabled = false
[feedback]
enabled = false
''')

class AppServer:
    def __init__(self,base):
        self.proc = subprocess.Popen([CLI,'app-server','--stdio','--strict-config'],cwd=base/'Canary',env=isolated(base),
                                    stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True)
        self.n=0
        self.call('initialize',dict(clientInfo=dict(name='canary_60',title='[Canary]',version='1.0'),capabilities=dict(experimentalApi=True)))
        self.send(dict(method='initialized',params={}))
    def send(self,data):
        self.proc.stdin.write(json.dumps(data)+'\n'); self.proc.stdin.flush()
    def call(self,method,params):
        self.n+=1
        self.send(dict(method=method,params=params,id=self.n))
        for line in self.proc.stdout:
            msg=json.loads(line)
            if msg.get('method') or msg.get('id')!=self.n:continue
            if 'error' in msg:raise ValueError(method+' '+str(msg['error'].get('code'))+' '+msg['error']['message'][:200])
            return msg['result']
        raise RuntimeError('app-server stopped at '+method)
    def close(self):
        self.proc.stdin.close()
        try:self.proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            self.proc.terminate()
            self.proc.wait(timeout=5)

def specimen(kind):
    import base64
    title = {'short':'[Canary] 甲 · 花园里的来信','long':'[Canary] 乙 · 水晶花的颜色','images':'[Canary] 丙 · 小小画展'}[kind]
    prompt={'short':'替我记下花园今天的颜色。','long':'整理这份色彩笔记，附上代码和表格。','images':'把这组画稿放进相簿。'}[kind]
    text="""天气很好，连信纸都染上了一点玫瑰色。我们把今天的颜色放在一起，等明天再来读。

| 时刻 | 颜色 | 光线 |
|---|---|---|
| 清晨 | 浅杏 | 花窗上的第一束光 |
| 午后 | 莓红 | 树影间的碎金 |
| 晚间 | 深梅 | 星光落进水晶 |

先挑一枝你最喜欢的花，留在这一页吧。
"""
    if kind in ('short','long'):
        text+=''.join("""
## 第 %d 组花枝

把点亮的颜色放进数组，每朵花保留自己的编号。

```typescript
interface Rose {
  id: number;
  tone: string;
}
const rose: Rose = {id: %d, tone: "blush"};
const colours = ["ivory", "blush", "plum"];
const petals = colours.map((tone, i) => ({
  tone,
  id: rose.id + i,
}));
```

留出一点安静的空白，方便在明天回来看时补上一行新的想法。
"""%(n,n*3) for n in range(1,55 if kind=="long" else 4))
    pics = []
    if kind=='images':
        import zlib,struct
        def block(typ,data):
            return struct.pack('!I',len(data))+typ+data+struct.pack('!I',zlib.crc32(typ+data))
        for n in range(16):
            size=112
            raw=b''.join(b'\0'+b''.join(bytes((210+((x+n)%40),122+(x+y+n)%130,185+(x+y+n)%65)) for x in range(size)) for y in range(size))
            png=b'\x89PNG\r\n\x1a\n'+block(b'IHDR',struct.pack('!2I5B',size,size,8,2,0,0,0))+block(b'IDAT',zlib.compress(raw))+block(b'IEND',b'')
            pics.append('data:image/png;base64,'+base64.b64encode(png).decode())
    return title,title+'\n\n'+prompt,text,pics

def populate(base):
    """Use a disposable server to create session metadata, then replay three local transcripts.
    inject_items alone populates model history only. Real UI replay needs typed event messages.
    The result is reopened and independently checked by the bundled app-server.
    """
    import time
    src=base/'seed'
    initialize(src)
    c=AppServer(src)
    data={}
    try:
        for kind in ('images','long','short'):
            title,prompt,reply,pics=specimen(kind)
            out=c.call('thread/start',dict(cwd=str(base/'Canary'),historyMode='legacy',
                ephemeral=False,sandbox='read-only',threadSource='canary_60'))
            tid=out['thread']['id']
            ask=[dict(type='input_text',text=prompt)]+[dict(type='input_image',image_url=p) for p in pics]
            c.call('thread/inject_items',dict(threadId=tid,items=[
               dict(type='message',role='user',content=ask),
               dict(type='message',role='assistant',phase='final_answer',content=[dict(type='output_text',text=reply)])]))
            data[kind]=dict(id=tid,title=title)
    finally:c.close()
    folder=src/'home/.codex'
    dest=base/'home/.codex'
    for file in folder.rglob('rollout-*.jsonl'):
        rows=list(map(json.loads,file.read_text().splitlines()))
        tid=rows[0]['payload']['id']
        kind=next(k for k,v in data.items() if v['id']==tid)
        title,prompt,reply,pics=specimen(kind)
        assert rows[-2]['payload']['role']=='user' and rows[-1]['payload']['role']=='assistant'
        turn=next(m['payload']['turn_id'] for m in rows if m['type']=='turn_context')
        stamp=rows[-1]['timestamp']
        sec=int(time.time())
        def event(name,**props):return dict(timestamp=stamp,type='event_msg',payload=dict(type=name,**props))
        entries=rows[:-2]+[event('task_started',turn_id=turn,started_at=sec),rows[-2],
            event('user_message',message=prompt,images=pics,local_images=[],text_elements=[]),rows[-1],
            event('agent_message',message=reply,phase='final_answer'),
            event('task_complete',turn_id=turn,last_agent_message=reply,completed_at=sec,duration_ms=1)]
        target=dest/file.relative_to(folder)
        target.parent.mkdir(parents=True,exist_ok=True)
        target.write_text(''.join(json.dumps(n,ensure_ascii=False)+'\n' for n in entries).replace(str(src),str(base)))
    c=AppServer(base)
    try:
        for _ in range(30):
            listed=c.call('thread/list',{})['data']
            if len(listed)==3:break
            time.sleep(.1)
        assert {n['id'] for n in listed}=={i['id'] for i in data.values()}
        for kind,entry in data.items():
            tid=entry['id']
            record=c.call('thread/read',dict(threadId=tid,includeTurns=True))['thread']
            assert len(record['turns'])==1
            turn=record['turns'][0]
            assert turn['status']=='completed'
            assert [i['type'] for i in turn['items']]==['userMessage','agentMessage']
            assert turn['items'][1]['text']==specimen(kind)[2]
            c.call('thread/name/set',dict(threadId=tid,name=entry['title']))
    finally:c.close()
    (base/'canaries.json').write_text(json.dumps(data))
    print('Three isolated [Canary] transcripts replayed and checked.',flush=True)

if __name__=='__main__':
    import tempfile
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix='canary60-',dir='/private/tmp') as stage:
        base=Path(stage)
        initialize(base)
        populate(base)
