"""Generate static analytics. Raw closes stay on the owner's computer."""
import argparse
from pathlib import Path
from datetime import datetime, timezone
import json
import numpy as np
from .events import START,read,seasons,analyze,correlations
from .models import evaluate


def clean(a):
    if isinstance(a,dict):
        return {k:clean(v) for k,v in a.items()}
    if isinstance(a,(list,tuple)):
        return [clean(v) for v in a]
    if isinstance(a,(float,np.floating)):
        return round(float(a),7)
    if isinstance(a,np.integer):
        return int(a)
    return a


def payload(data,year,private=False):
    series={k:seasons(data,k,year) for k in START}
    return assemble(series,year,private)


def assemble(series,year,private=False):
    result=dict(year=year,built=datetime.now(timezone.utc).isoformat(timespec='seconds'),
                private=private,corr=correlations(series),assets={})
    for key,rows in series.items():
        completed=[s for s in rows if s['ret'] is not None]
        stats=analyze(completed)
        model=evaluate(rows,key in ['btc','utc'])
        current=rows[-1]
        day=len(current['path'])-1
        rest=None
        if 0<day<7:
            ratios=[((100+s['ret'])/(100+s['path'][day])-1)*100 for s in completed]
            rest=dict(mean=np.mean(ratios),median=np.median(ratios),
                      band=list(np.quantile(ratios,[.1,.9])))
        if not private:
            for s in rows:
                if key in ('nas','sp') or s['y']>=2026:
                    s.pop('px',None)
                s.pop('daily',None)
                s.pop('macro',None)
                if s!=current:
                    s.pop('x',None)
                s['path']=[round(v,3) for v in s['path']]
        result['assets'][key]=dict(rows=rows,stats=stats,model=model,rest=rest)
        print(f"{key:4} n={stats['n']}  {model['reg']} / {model['prob']}  Ridge MAE "
              f"{model['test']['ridge']['mae']:.3f} -> {model['test']['resid']['mae']:.3f}")
    return clean(result)


def write(dest,obj):
    content=json.dumps(obj,ensure_ascii=False,allow_nan=False,separators=(',',':'))
    dest.parent.mkdir(exist_ok=True,parents=True)
    temp=dest.with_suffix('.tmp')
    temp.write_text("window.RALLY="+content+";\n",encoding='utf8')
    temp.replace(dest)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--input',type=Path,default=Path('.cache/market.json'))
    parser.add_argument('--year',type=int,required=True)
    parser.add_argument('--private',action='store_true')
    args=parser.parse_args()
    data=read(args.input)
    obj=payload(data,args.year,args.private)
    dest=Path('private/data.js' if args.private else 'site/data.js')
    write(dest,obj)
