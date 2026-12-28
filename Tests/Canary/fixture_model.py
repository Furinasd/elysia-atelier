"""One disposable loopback-only mock model. No credentials, content logs or tools run here."""
import contextlib
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
import json
import secrets
from threading import Thread
from time import sleep, time
from uuid import uuid4


def response(message=None, tool=None, pause=0):
    key=uuid4().hex
    item_id=('fc_' if tool else 'msg_')+key
    item=dict(id=item_id,type='message',role='assistant',phase='final_answer',
              content=[dict(type='output_text',text=message,annotations=[])],status='completed')
    if tool:
        kind,params=tool
        item=dict(id=item_id,type='function_call',call_id='call_'+key,name=kind,arguments=json.dumps(params),status='completed')
        if kind.startswith('request_user_input'):item['namespace']='message_user'
        if kind=='request_permissions':item['namespace']='permissions'
    meta=dict(id='resp_'+key,object='response',created_at=int(time()),model='local',status='in_progress',output=[])
    yield dict(type='response.created',response=meta)
    if pause:sleep(pause)
    skeleton={**item,'status':'in_progress'}
    if tool:skeleton['arguments']=''
    else:skeleton['content']=[]
    yield dict(type='response.output_item.added',output_index=0,item=skeleton)
    if not tool:
        ref=dict(output_index=0,item_id=item_id,content_index=0)
        yield dict(type='response.content_part.added',**ref,part=dict(type='output_text',text='',annotations=[]))
        yield dict(type='response.output_text.delta',**ref,delta=message)
        yield dict(type='response.output_text.done',**ref,text=message)
        yield dict(type='response.content_part.done',**ref,part=item['content'][0])
    yield dict(type='response.output_item.done',output_index=0,item=item)
    meta.update(status='completed',output=[item],usage=dict(input_tokens=143,output_tokens=23,total_tokens=166,
                 input_tokens_details=dict(cached_tokens=80),output_tokens_details=dict(reasoning_tokens=0)))
    yield dict(type='response.completed',response=meta)


@contextlib.contextmanager
def offline(base, *, delay=6):
    config=base/'home/.codex/config.toml'
    content=config.read_text()
    assert str(base).startswith('/private/tmp/canary60-') and not (config.parent/'auth.json').exists()
    assert 'base_url = "http://127.0.0.1:0/v1"' in content and 'model_provider = "canary"' in content
    token=secrets.token_hex(16)
    calls=[]
    pending=set()
    class Model(BaseHTTPRequestHandler):
        def log_message(self,*a):pass
        def do_POST(self):
            if self.path != '/'+token+'/v1/responses':
                print('Rejected non-Canary path',flush=True)
                self.send_error(404)
                return
            self.connection.settimeout(5)
            size=int(self.headers.get("content-length","0"))
            if not 0<size<=2097152 or self.headers.get('Authorization') or self.headers.get('Content-Encoding'):
                print('Only unauthenticated, uncompressed test requests are allowed',flush=True)
                self.send_error(400)
                return
            data=json.loads(self.rfile.read(size))
            tools={tool.get('name') for tool in data.get('tools',[])}
            tools.update(child['name'] for ns in data.get('tools',[]) if ns.get('name') in ('message_user','permissions') for child in ns.get('tools',[]))
            input_items=data.get("input",[])
            last=next((m for m in reversed(input_items) if m.get("role")=="user"),{})
            txt=' '.join(x.get("text","") for x in last.get('content',[]) if isinstance(x,dict))
            tag=next((id for id in ['question','approval','wait','short','finish','abort','draft','failure','background'] if '[Canary] '+id in txt),'title')
            prior=tag in pending
            print('Local model',tag,'followup' if prior else 'start',flush=True)
            calls.append(tag)
            line='[Canary] 花笺在这里。'
            pause=.6
            tool=None
            if tag=='question' and not prior:
                # A missing tool is a fixture failure, never a successful
                # short answer or permission to use an undeclared tool.
                kind=next((n for n in ('request_user_input','request_user_input_async') if n in tools),None)
                if not kind:
                    print('Canary question tool unavailable',flush=True)
                    self.send_error(400,'Canary question tool unavailable')
                    return
                tool=(kind,dict(questions=[dict(id='shade',header='花色',question='[Canary] 这张信纸选什么颜色？',
                    options=[dict(label='月白',description='浅色信笺'),dict(label='深梅',description='深色信笺')])]))
            if tag=='approval' and not prior:
                if 'request_permissions' not in tools:
                    print('Canary approval tool unavailable',flush=True)
                    self.send_error(400,'Canary approval tool unavailable')
                    return
                # Ask only for a disposable empty folder. No shell tool or file
                # operation is exposed. Leave it pending in the window. The
                # separate stdio contract test replies with no permissions.
                tool=('request_permissions',dict(reason='[Canary] 临时空目录的写入权限，请拒绝。',
                    permissions=dict(file_system=dict(write=[str(base/'Canary')]))))
            if tool:
                pending.add(tag)
                pause=delay
            if tag=='wait':pause=24
            if tag=='abort':pause=25
            if tag=='draft':pause=5
            if tag=='background':pause=4
            if tag=='failure':
                # A real non-retryable rejection, long enough for the client
                # to display the in-progress turn before it becomes failed.
                sleep(1.5)
                body=json.dumps(dict(error=dict(type='invalid_request_error',
                    message='[Canary] Expected local fixture rejection.'))).encode()
                self.send_response(400)
                self.send_header('Content-Type','application/json')
                self.send_header('Content-Length',str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return
            if tag=='title':line='[Canary] 花园来信'
            self.send_response(200)
            self.send_header('Content-Type','text/event-stream')
            self.send_header('Cache-Control','no-store')
            self.end_headers()
            try:
                for i,e in enumerate(response(line,tool,pause)):
                    e['sequence_number']=i
                    self.wfile.write(('event: '+e['type']+'\ndata: '+json.dumps(e)+'\n\n').encode())
                    self.wfile.flush()
            except (ConnectionResetError,BrokenPipeError):return
    with ThreadingHTTPServer(('127.0.0.1',0),Model) as server:
        address='http://127.0.0.1:'+str(server.server_port)+'/'+token+'/v1'
        config.write_text('approval_policy = "on-request"\nsandbox_mode = "read-only"\n' +
            content.replace('http://127.0.0.1:0/v1',address) + '\n[features]\ndefault_mode_request_user_input = true\nrequest_permissions_tool = true\n')
        thread=Thread(target=server.serve_forever,daemon=True)
        thread.start()
        try:yield calls
        finally:
            server.shutdown()
            thread.join()
            config.write_text(content)
