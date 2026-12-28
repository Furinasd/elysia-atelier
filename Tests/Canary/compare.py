#!/usr/bin/env python3
"""Summarize completed runs only, keeping quick checks, mismatches and failures separate."""
import argparse
import collections
import json
import math
import statistics
import sys
from pathlib import Path

def percentile(data,p):
    if not data: raise ValueError('missing timing samples')
    return sorted(data)[math.ceil(len(data)*p)-1]

def one(records,name):
    values=records[name]
    if len(values)!=1: raise ValueError('expected one '+name)
    return values[0]

def process(path):
    logs=collections.defaultdict(list)
    for line in (path/'results.jsonl').read_text().splitlines():
        r=json.loads(line)
        logs[r['name']].append(r['body'])
    if logs['failed']:raise ValueError('test failed')
    if not logs['benchmarkComplete']:raise ValueError('incomplete or not a benchmark')
    if one(logs,'closed')['exit']!=0:raise ValueError('canary did not exit normally')
    run=one(logs,'run')
    completion=one(logs,'benchmarkComplete')
    quick=completion['short']
    protocol=completion.get('protocol',1)
    labels=lambda name,key='name': {o[key]:o for o in logs[name]}
    meter=labels('meter','label')
    env=one(logs,'environment')
    end=one(logs,'environmentEnd')
    screen=one(logs,'screen')
    typed=labels('inputMs')
    frame=labels('frameSamples')
    page=labels('steady')
    nav=one(logs,'switchMs')
    reference=one(logs,'frameReference')['p50'] if protocol>=2 else None
    if protocol>=2:
        if len(logs['preheat'])!=2 or any(n['after']['painted']!=n['after']['blocks'] for n in logs['preheat']):
            raise ValueError('incomplete syntax warm-up')
        if one(logs,'images')['decoded']<16:raise ValueError('incomplete image set')
        if not quick and 'idle' not in meter:raise ValueError('missing idle interval')
    environment=[env[k] for k in ('chip','ramMiB','system','supply','lowPower','w','h','hz')]+[screen[k] for k in ('width','height','dpr')]+[run['official'],run['voiceFiles'],run['prefs'].get('pic'),run['prefs']['volume']]
    flags=[]
    if env!=end:flags.append('environment changed')
    if any(m['maxTemp']>1 for m in meter.values()):flags.append('thermal pressure')
    if max(m['maxPressure'] for m in meter.values())>2:flags.append('memory pressure')
    if any(m['energy']<=0 for m in meter.values()):flags.append('energy unavailable')
    if not quick and nav['n']<40:raise ValueError('fewer than 10 routes')
    result={'group':run['group'],'version':run['version'],'engine':run['engine'],'environment':environment,
            'quick':quick,'protocol':protocol,'style':run['prefs'].get('companionship'),'reference':reference,'flags':flags,'name':path.name,'metrics':{'switchP95ms':nav['p95']}}
    if protocol>=3:
        switches=logs['switch']
        first=one(logs,'firstEditor')
        if not first['interactive']:raise ValueError('not initially interactive')
        if len(switches)!=(2 if quick else 10):raise ValueError('incomplete navigation')
        result['metrics']['setupToEditorMs']=first['elapsedMs']
        for pace in ['fast','slow']:
            moves=[t['ms'] for row in switches if row['pacing']==pace for t in row['records']]
            result['metrics'][pace+'SwitchP95ms']=percentile(moves,.95)
        if run['group'] in ['C','D']:
            visual=[r for r in logs['visual'] if r['label'] in ['long-fast','long-slow']]
            if len(visual)!=2:raise ValueError('incomplete long-page decoration sample')
            result['visual']=visual
            if any(r['reduced'] for r in visual):flags.append('reduced motion')
            if run['group']=='C' and any(r['perf']!='active' or r['petals'] or r['jewel'] for r in visual):flags.append('long visual budget mismatch')
            if run['group']=='D' and any(r['perf']!='full' or not r['petals'] or 'ely-page-petal' not in r['names'] for r in visual):flags.append('full decoration not observed')
            onsets=[s for row in switches for s in row['onsets']]
            result['feedback']={'landings':len(onsets)}
            for key in ['audioMs','createdMs']:
                samples=[v for row in onsets for v in row[key]]
                result['feedback'][key]={'n':len(samples),'p95':percentile(samples,.95) if samples else None}
                if result['style']=='lively' and any(len(r[key])!=1 for r in onsets):flags.append('incomplete '+key)
        for label in ['idle','background','switch']:
            if label in meter and meter[label]['changed']:flags.append(label+' process churn')
    for k in ('long','short'):
        src=meter['scroll-'+k]
        stats=typed[k];frames=frame[k]['frames']
        p50=percentile(frames,.5)
        if reference and abs(reference-p50)>reference*.20:flags.append(k+' frame cadence shifted')
        if protocol>=3:
            result['metrics'].update({k+'InputCpuS':meter['input-'+k]['cpu'],k+'StartMiB':src['startMiB']})
            moved=labels('scroll')[k]
            if moved['inputScheduleMs']['p95']>50:flags.append(k+' wheel schedule delayed')
        if not quick and len(stats['samples'])<100:raise ValueError('fewer than 100 text samples')
        if not quick and not 59.9<=src['s']<=61.5:flags.append(k+' duration')
        if src['changed']:flags.append(k+' process churn')
        if run['group']=='B' and k=='long' and page[k]['perf']!='active':flags.append('baseline budget inactive')
        if page[k].get('editorHit')!=True:raise ValueError('editor not interactive')
        if reference:
            result['metrics'][k+'ThresholdPct']=100*sum(v>1.5*reference for v in frames)/len(frames)
        result['metrics'].update({k+'InputP95ms':stats['p95'],k+'InputP50ms':stats['p50'],
          k+'FrameRefMs':p50,k+'FrameP95ms':percentile(frames,.95),
          k+'SlowPct':100*sum(v>1.5*p50 for v in frames)/len(frames),
          k+'EndMiB':src['endMiB'],k+'PeakMiB':src['peakMiB'],k+'EnergyJ':src['energy'],
          k+'CpuS':src['cpu'],k+'GpuHelperCpuS':src['roles']['gpu']['cpu']})
    for k in ['idle','background','switch']:
        if k not in meter:continue
        result['metrics'].update({k+'EnergyJ':meter[k]['energy'],k+'CpuS':meter[k]['cpu'],k+'EndMiB':meter[k]['endMiB']})
    return result

def summarize(runs):
    if not runs:raise ValueError('No completed benchmarks selected')
    if len({tuple(r['environment']) for r in runs})!=1:raise ValueError('Mismatched hardware, power, dimensions, official versions or preferences')
    if len({r['protocol'] for r in runs})>1:raise ValueError('Different measurement protocols cannot be combined')
    if len({r['style'] for r in runs if r['group'] in ['C','D']})>1:raise ValueError('Different companion styles')
    if len({r['quick'] for r in runs})>1:raise ValueError('Quick and complete runs cannot be combined')
    for variants in ['AB','CD']:
        if len({r['engine'] for r in runs if r['group'] in variants})>1:raise ValueError('Mismatched signed engines within '+variants)
    stats={}
    for key in runs[0]['metrics']:
        grouped=collections.defaultdict(list)
        result={}
        for r in runs:grouped[r['group']].append(r['metrics'][key])
        for group,v in grouped.items():
            result[group]=dict(n=len(v),median=statistics.median(v),min=min(v),max=max(v))
        for a,b in [('D','C'),('C','B'),('C','A')]:
            if a in grouped and b in grouped:
                result[a+'-'+b]=result[a]['median']-result[b]['median']
                if a=='D' and len(grouped[a])==len(grouped[b]):
                    result['D-C_pairs']=[d-c for d,c in zip(grouped[a],grouped[b])]
        stats[key]=result
    if runs[0]['protocol']>=3:
        for key in ('audioMs','createdMs'):
            grouped=collections.defaultdict(list)
            for r in runs:
                if 'feedback' not in r:continue
                value=r['feedback'][key]['p95']
                if value is not None:grouped[r['group']].append(value)
            if grouped:
                stats['page'+key[0].upper()+key[1:-2]+'P95ms']={k:dict(n=len(v),median=statistics.median(v),min=min(v),max=max(v)) for k,v in grouped.items()}
    return {'runs':runs,'summary':stats}

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('directories',nargs='+',type=Path,help='One results directory per benchmark, in order of execution.')
    args=p.parse_args()
    selected=[]
    if len({p.resolve() for p in args.directories})!=len(args.directories):sys.exit('Duplicate result directory')
    for path in args.directories:
        try: selected.append(process(path))
        except (ValueError,KeyError,FileNotFoundError) as e: sys.exit(path.name+' rejected: '+str(e))
    print(json.dumps(summarize(selected),indent=2,ensure_ascii=False))
