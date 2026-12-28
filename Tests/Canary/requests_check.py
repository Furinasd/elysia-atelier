"""Exercise the shipped app-server against one local offline Canary provider."""
import argparse
from contextlib import contextmanager
import json
from pathlib import Path
from queue import Empty, Queue
from tempfile import TemporaryDirectory
from threading import Thread
from time import monotonic, sleep

from seed import initialize, AppServer
from fixture_model import offline

PENDING = {
    'question': ('item/tool/requestUserInput', 'waitingOnUserInput'),
    'approval': ('item/permissions/requestApproval', 'waitingOnApproval'),
}


@contextmanager
def conversation(base):
    client = AppServer(base)
    try:
        started = client.call('thread/start', dict(
            cwd=str(base/'Canary'), ephemeral=True, approvalPolicy='on-request',
            sandbox='read-only', threadSource='canary_60'))
        messages = Queue()
        def read():
            for line in client.proc.stdout:
                messages.put(json.loads(line))
        Thread(target=read, daemon=True).start()
        yield client, started['thread']['id'], messages
        assert not list((base/'Canary').iterdir())
    finally:
        client.close()


def begin(client, tid, scenario, request_id):
    item = dict(type='text', text='[Canary] '+scenario, text_elements=[])
    client.send(dict(id=request_id, method='turn/start', params=dict(threadId=tid, input=[item])))


def test(base, scenario, *, hold=False):
    kind, event = PENDING[scenario]
    with conversation(base) as (client, tid, messages):
        begin(client, tid, scenario, 10)
        requested, flags = [], []
        deadline = monotonic()+18
        observed = None
        while True:
            timeout = deadline-monotonic()
            if timeout <= 0:
                assert hold and observed and monotonic()-observed >= 2.5, 'Missing response or pending flag'
                break
            try:
                msg = messages.get(timeout=timeout)
            except Empty:
                continue
            method = msg.get('method')
            if not method:
                assert 'error' not in msg
                continue
            params = msg.get('params', {})
            if 'id' in msg:
                assert method == kind and params.get('threadId') == tid and not requested
                requested.append(method)
                if not hold:
                    # The only approval response is an empty grant for this turn.
                    reply = (dict(permissions={}, scope='turn') if scenario == 'approval'
                             else dict(answers=dict(shade=dict(answers=['月白']))))
                    client.send(dict(id=msg['id'], result=reply))
            if params.get('threadId') != tid:
                continue
            assert method != 'error'
            if method == 'thread/status/changed':
                flags.extend(params['status'].get('activeFlags', []))
            elif method == 'turn/completed':
                assert not hold and params['turn']['status'] == 'completed'
                break
            if hold and requested and event in flags and observed is None:
                observed = monotonic()
                deadline = observed+2.5
        assert requested == [kind] and set(flags) == {event}
        print('Request', kind, event, 'pending 2500ms' if hold else 'answered', flush=True)


def terminal_states(base, scenarios):
    with conversation(base) as (client, tid, messages):
        for i, scenario in enumerate(scenarios):
            outcome = {'abort': 'interrupted', 'failure': 'failed'}.get(scenario, 'completed')
            begin(client, tid, scenario, 20+i)
            started, start, errors = None, monotonic(), 0
            while True:
                remaining = start+36-monotonic()
                assert remaining > 0, scenario
                msg = messages.get(timeout=remaining)
                method = msg.get('method')
                if not method:
                    assert 'error' not in msg
                    continue
                assert 'id' not in msg, 'Unexpected user request'
                params = msg.get('params', {})
                if params.get('threadId') != tid:
                    continue
                if method == 'turn/started':
                    assert started is None
                    started = params['turn']['id']
                    if scenario == 'abort':
                        sleep(.95)
                        client.send(dict(id=50, method='turn/interrupt', params=dict(threadId=tid, turnId=started)))
                elif method == 'thread/status/changed':
                    assert not params['status'].get('activeFlags')
                elif method == 'error':
                    errors += 1
                elif method == 'turn/completed':
                    turn = params['turn']
                    assert started and turn['id'] == started and turn['status'] == outcome
                    assert bool(turn.get('error')) == (outcome == 'failed')
                    assert errors == int(outcome == 'failed')
                    if scenario == 'wait':
                        assert monotonic()-start >= 20
                    print('Terminal', scenario, outcome, 'errors', errors, flush=True)
                    break


def main():
    if not __debug__:
        raise RuntimeError('Requires enabled assertions')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--extended', action='store_true', help='Also leave requests pending and check terminal states')
    args = parser.parse_args()
    with TemporaryDirectory(dir='/private/tmp', prefix='canary60-') as name:
        base = Path(name)
        initialize(base)
        with offline(base, delay=.25) as calls:
            for scenario in PENDING:
                test(base, scenario)
            assert calls == ['question', 'question', 'approval', 'approval']
            print('Request test passed. Local model responses', len(calls))
        if args.extended:
            # A fresh provider resets the synthetic follow-up state.
            with offline(base, delay=.5) as calls:
                for scenario in PENDING:
                    test(base, scenario, hold=True)
                tasks = ['wait', 'short', 'finish', 'draft', 'abort', 'background', 'failure']
                terminal_states(base, tasks)
                assert calls == [*PENDING, *tasks]
                print('Extended checks passed. No test folder writes or permission grants.')


if __name__ == '__main__':
    main()
