"""Free source ingestion. Filter while streaming, retain only the event windows."""
from datetime import datetime, date, timezone, timedelta
from pathlib import Path
from urllib.request import Request, urlopen
import csv
import io
import json
import time
from .events import calendar, seasons, START, unique

RAW="https://raw.githubusercontent.com/"
ARCHIVE=RAW+"fja05680/dow-sp500-100-years/master/SP500.csv"
COINS=RAW+"coinmetrics/data/master/csv/btc.csv"
BITSTAMP=RAW+"rcaljouw/btc-price-history/main/data/btc-usd-daily.csv"
FRED="https://fred.stlouisfed.org/graph/fredgraph.csv?id="
MACRO={'fed':'FEDFUNDS','cpi':'CPIAUCNS','vix':'VIXCLS','ten':'DGS10','usd':'DTWEXBGS'}
CUTOFF=date(2026,1,8)


def download(url):
    for tries in range(3):
        try:
            with urlopen(Request(url,headers={'User-Agent':'SantaRallyAI/1.0 research'}),timeout=45) as response:
                yield from csv.reader(io.TextIOWrapper(response,encoding='utf-8-sig'))
            return
        except (OSError,UnicodeError) as exc:
            if tries==2:
                raise RuntimeError('Could not read '+url) from exc
            time.sleep(2**tries)


def streamed(rows,col,lower,upper,months=('11','12','01')):
    header=next(rows)
    if col not in header:
        raise ValueError(f'Missing column {col}: {header[:3]}')
    i=header.index(col)
    for row in rows:
        if not row or row==header:
            continue
        d=row[0][:10]
        if d<lower or d>upper or d[5:7] not in months:
            continue
        if d[5:7]=='01' and d[8:]>'09':
            continue
        if d[5:7]=='11' and d[8:]<'08' and len(months)>2:
            continue
        if row[i] in ('','.','null'):
            continue
        date.fromisoformat(d)
        yield d,float(row[i])


def take(dct,y,origin,crypto):
    dec=sorted(d for d in dct if d.startswith(f'{y}-12'))
    jan=sorted(d for d in dct if d.startswith(f'{y+1}-01'))
    before=sorted(d for d in dct if d<=origin and d>=f'{y}-11-08')[-26:]
    after=[d for d in dec if d>origin]+jan[:7 if crypto else 2]
    return {d:dct[d] for d in before+after}


def reduce_windows(prices,year):
    data={'nas':{},'sp':{},'btc':{}}
    end=max(d for d in prices['sp'] if d.startswith('1949-12'))
    data['sp'][end]=prices['sp'][end]
    for y in range(1950,year+1):
        dec=sorted(d for d in prices['sp'] if d.startswith(f'{y}-12'))
        origin=calendar(y)[0] if y==year else dec[-6]
        for k in data:
            if START[k]>y:
                continue
            if k=='nas' and y<year:
                actual=sorted(d for d in prices[k] if d.startswith(f'{y}-12'))[-6:]
                if actual!=dec[-6:]:
                    raise ValueError(f'Check missing sessions {y}')
            data[k].update(take(prices[k],y,origin,k=='btc'))
    return data


def collect(today):
    year=today.year if today.month==12 else today.year-1
    upper=str(min(today-timedelta(days=1),date(year+1,1,9)))
    def series(url,col,start,**kwargs):
        return unique(streamed(download(url),col,start,upper,**kwargs))
    nas=series(FRED+'NASDAQCOM&cosd=1971-11-08','NASDAQCOM','1971-11-08')
    sp={d:round(v,2) for d,v in series(ARCHIVE,'Close','1949-12-20').items()}
    live=series(FRED+'SP500','SP500','2017-01-01')
    for d,v in live.items():
        if d in sp and abs(sp[d]-v)>.10:
            raise ValueError(f'Check overlapping SP feeds at {d}')
        sp[d]=v
    btc={d:v for d,v in series(COINS,'PriceUSD','2010-11-08').items() if d<str(CUTOFF)}
    btc.update(series(BITSTAMP,'close','2026-11-08'))
    data=reduce_windows(dict(nas=nas,sp=sp,btc=btc),year)
    for k,series_id in MACRO.items():
        months=('08','11') if k=='fed' else ('09',) if k=='cpi' else ('12',)
        values=series(FRED+series_id,series_id,'1949-01-01',months=months)
        data[k]={d:v for d,v in values.items() if k in ('fed','cpi') or '04'<=d[8:]<='23'}
    for k in START:
        rows=seasons(data,k,year)
        last=rows[-1]
        # Reject stale data, but allow a trading day for feeds to settle.
        if any(d<str(today-timedelta(days=2)) and d not in data['btc' if k=='utc' else k] for d in last['days']):
            raise ValueError(f'{k} has stale or incomplete observations')
    return data,year


def save_snapshot(data,year,directory=Path('.cache')):
    directory.mkdir(parents=True,exist_ok=True)
    tmp=directory/'market.tmp'
    tmp.write_text(json.dumps(data,allow_nan=False,sort_keys=True,separators=(',',':')))
    tmp.replace(directory/'market.json')
    (directory/'year').write_text(str(year))


if __name__=='__main__':
    data,year=collect(datetime.now(timezone.utc).date())
    save_snapshot(data,year)
    print(f"Collected seasons through {year}. Raw data remain local.")
