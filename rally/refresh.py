"""Season-only update. A new release requires all expected event closes."""
from datetime import date, datetime, timezone, timedelta
import csv
import io
import json
import math
from urllib.request import Request, urlopen

from .events import START, calendar, dates, features, change, unique
from .sample import SITE, SAMPLE
from .build import assemble, write
from .collect import BITSTAMP, FRED, streamed


def read_url(url):
    req=Request(url,headers={'User-Agent':'Mozilla/5.0 (compatible; SantaRallyAI/1.0)'})
    with urlopen(req,timeout=12) as r:
        return r.read().decode('utf-8-sig')


def yahoo(k,start,stop):
    symbol={'nas':'%5EIXIC','sp':'%5EGSPC'}[k]
    def epoch(d):
        return int(datetime.fromisoformat(d).replace(tzinfo=timezone.utc).timestamp())
    url=(f'https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?interval=1d'
         f'&period1={epoch(start)}&period2={epoch(stop)+86400}')
    series=json.loads(read_url(url))['chart']['result'][0]
    px=series['indicators']['quote'][0]['close']
    return unique((str(datetime.fromtimestamp(ts,timezone.utc).date()),round(float(v),2))
                  for ts,v in zip(series['timestamp'],px,strict=True) if v is not None)


def public_csv(url,col,start,stop):
    return unique(streamed(csv.reader(io.StringIO(read_url(url))),col,start,stop))


def fetch_window(k,y,stop):
    start=f'{y}-11-08'
    if k=='btc':
        sources=[('Bitstamp',lambda:public_csv(BITSTAMP,'close',start,stop))]
    else:
        name={'nas':'NASDAQCOM','sp':'SP500'}[k]
        sources=[('Yahoo Finance',lambda:yahoo(k,start,stop)),
                 ('FRED',lambda:public_csv(FRED+name,name,start,stop))]
    required=[d for d in calendar(y) if d<=stop]
    if k=='btc':
        required+=[d for d in dates({},y,'utc',True) if d<=stop]
    for source,fn in sources:
        try:
            px={d:p for d,p in fn().items() if start<=d<=stop}
            if not px or any(p<=0 or not math.isfinite(p) for p in px.values()):
                raise ValueError('missing or invalid prices')
            if not set(required).issubset(px):
                raise ValueError('incomplete trading dates')
            if k!='btc' and sorted(d for d in px if d>=calendar(y)[0])!=required:
                raise ValueError('exchange calendar changed')
            if k=='btc' and max(px)<stop:
                raise ValueError('awaiting UTC close')
            print(k,y,source,max(px),flush=True)
            return px
        except (OSError,KeyError,ValueError,TypeError,IndexError,StopIteration) as exc:
            print(k,source,str(exc)[:130],flush=True)
    raise RuntimeError(f'No complete event window for {k} {y}')


def update(today,fetch=fetch_window):
    doc=json.loads(SITE.read_text().split('=',1)[1].strip(' ;\n'))
    samples=json.loads(SAMPLE.read_text())
    first=doc['year']
    year=today.year if today.month==12 else today.year-1
    if year<first:
        raise ValueError('Refusing to backdate the published archive')
    series={k:[] for k in START}
    for k in START:
        for old,record in zip(doc['assets'][k]['rows'],samples[k],strict=True):
            assert old['y']==record['y']
            if old['y']<first:
                series[k].append(dict(old,x=dict(record['x'],ytd=record['ytd']),
                                      ret=record['ret'],macro=dict(delta=record['delta'])))
    previous={}
    for y in range(first,year+1):
        stop=str(min(today-timedelta(days=1),date(y+1,1,9)))
        window={k:fetch(k,y,stop) for k in ('nas','sp','btc')}
        for k in START:
            ticker='btc' if k=='utc' else k
            px=window[ticker]
            ds=dates({},y,k,True)
            obs=[d for d in ds if d<=stop]
            prices=[px[d] for d in obs]
            original=doc['assets'][k]['rows'][-1] if y==first else None
            if original and len(prices)<len(original['path']):
                raise ValueError('Refusing a stale refresh')
            path=[change(prices[0],p) for p in prices]
            if original and any(abs(a-b)>.002 for a,b in zip(original['path'],path)):
                raise ValueError(f'Verify changed observations for {k}')
            x=features({**previous.get(ticker,{}),**px},y,ds[0],ticker=='btc') if prices else None
            if x and original and original.get('x'):
                # Preserve the frozen pre-season inputs even after historical revisions.
                x.update(samples[k][-1]['x'])
                x['ytd']=samples[k][-1]['ytd']
            elif x and original and k=='utc':
                x['ytd']=change(doc['assets'][k]['rows'][-2]['px'][5],prices[0])
            delta=samples[k][-1]['delta'] if original else None
            if k=='utc' and original:
                delta=samples['btc'][-1]['delta']
            row=dict(y=y,days=ds,path=path,px=prices,x=x,macro=dict(delta=delta),
                     ret=path[-1] if len(path)==8 else None)
            series[k].append(row)
        previous=window
    return assemble(series,year)


if __name__=='__main__':
    write(SITE,update(datetime.now(timezone.utc).date()))
