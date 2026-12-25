"""Export only derived training columns, or reproduce a fit without vendor pulls."""
from pathlib import Path
import json
import argparse
from .events import START,read,seasons
from .models import FEATURES,evaluate
from .build import clean,write

SAMPLE=Path('research/features.json')
SITE=Path('site/data.js')


def export(year):
    raw=read(Path('.cache/market.json'))
    records={}
    for k in START:
        rows=seasons(raw,k,year)
        records[k]=[dict(y=s['y'],ret=s['ret'],ytd=s['x']['ytd'] if s['x'] else None,
                        delta=s['macro']['delta'] if s['macro'] else None,x={f:float(s['x'][f]) for f in FEATURES} if s['x'] else None)
                    for s in rows]
    SAMPLE.write_text(json.dumps(records,separators=(',',':'),allow_nan=False)+'\n')


def replay():
    doc=json.loads(SITE.read_text().split('=',1)[1].strip(' ;\n'))
    records=json.loads(SAMPLE.read_text())
    for k,sample in records.items():
        a=doc['assets'][k]
        assert len(a['rows'])==len(sample)
        for source,stored in zip(sample,a['rows'],strict=True):
            assert source['y']==stored['y'] and clean(source['ret'])==stored['ret']
            if source['x'] is not None:
                assert set(source['x'])==set(FEATURES)
        model=evaluate(sample,k in ('btc','utc'))
        a['model']=clean(model)
        print(k,model['reg'],model['prob'],'holdout XGBoost',model['test'].get('xgb','unavailable'))
    write(SITE,doc)


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--export',type=int,metavar='YEAR')
    args=p.parse_args()
    export(args.export) if args.export else replay()
