"""One observation per December, with separate US and UTC Bitcoin clocks."""
from datetime import date, timedelta
import json
import numpy as np
from scipy.stats import binomtest, t

START = {"nas":1971, "sp":1950, "btc":2010, "utc":2010}
DAY = timedelta(days=1)


def unique(pairs):
    result = {}
    for k,v in pairs:
        if k in result and v != result[k]:
            raise ValueError(f"Conflicting observations at {k}")
        result[k] = v
    return result


def read(path):
    data = json.loads(path.read_text(), object_pairs_hook=unique)
    for asset, values in data.items():
        for d,x in values.items():
            date.fromisoformat(d)
            if not np.isfinite(x) or (asset in START and x <= 0):
                raise ValueError(f"Invalid {asset} close on {d}")
    return data


def calendar(year):
    """Upcoming NYSE sessions. Historical events use observed exchange dates."""
    xmas, new = date(year,12,25), date(year+1,1,1)
    closed = {xmas, new}
    if xmas.weekday() == 5:
        closed.add(xmas-DAY)
    if xmas.weekday() == 6:
        closed.add(xmas+DAY)
    if new.weekday() == 6:
        closed.add(new+DAY)
    trade = lambda d: d.weekday() < 5 and d not in closed
    dec = [date(year,12,i) for i in range(15,32)]
    jan = [date(year+1,1,i) for i in range(1,9)]
    return [str(d) for d in list(filter(trade,dec))[-6:]+list(filter(trade,jan))[:2]]


def dates(data, year, key, active):
    if key == 'utc':
        return [str(date(year,12,26)+i*DAY) for i in range(8)]
    if active:
        return calendar(year)
    def reported(ticker):
        dec = sorted(d for d in data[ticker] if d.startswith(f"{year}-12"))
        jan = sorted(d for d in data[ticker] if d.startswith(f"{year+1}-01"))
        if len(dec)<6 or len(jan)<2:
            raise ValueError(f"Incomplete {year} {ticker}")
        return dec[-6:] + jan[:2]
    obs = reported('sp')
    if year >= 1971 and reported('nas') != obs:
        raise ValueError(f"Exchange dates disagree in {year}")
    return obs


def change(a,b):
    return (b/a-1)*100


def macro(data,y,origin):
    # Revised series are only used in retrospective strata, never model inputs.
    def recent(k, lag):
        cutoff = str(date.fromisoformat(origin)-lag*DAY)
        eligible = [d for d in data[k] if d.startswith(str(y)) and d<=cutoff]
        return data[k][max(eligible)] if eligible else None
    fed = data['fed']
    a,b = fed.get(f'{y}-08-01'),fed.get(f'{y}-11-01')
    c,d = data['cpi'].get(f'{y-1}-09-01'),data['cpi'].get(f'{y}-09-01')
    return dict(rate=b, delta=None if a is None or b is None else b-a,
                inflation=change(c,d) if c and d else None, vix=recent('vix',3),
                ten=recent('ten',4),usd=recent('usd',10))


def features(prices, y, origin, crypto):
    prior = sorted(d for d in prices if d<=origin and d>=str(date.fromisoformat(origin)-45*DAY))[-26:]
    if len(prior) != 26 or prior[-1]!=origin:
        raise ValueError(f"Short history {origin}")
    gaps=np.diff([date.fromisoformat(d).toordinal() for d in prior])
    if max(gaps) > (1 if crypto else 5):
        raise ValueError(f"Price gap before {origin}")
    x=np.array([prices[d] for d in prior])
    r=change(x[:-1],x[1:])
    diff=np.diff(x)[-14:]
    gain,loss=np.maximum(diff,0).sum(),np.maximum(-diff,0).sum()
    def ema(n):
        v=x[0]
        for item in x[1:]:
            v+=(item-v)*2/(n+1)
        return v
    end=max((d for d in prices if d.startswith(f'{y-1}-12')), default=None)
    return dict(m5=change(x[-6],x[-1]),m20=change(x[-21],x[-1]),
                vol=r[-20:].std(ddof=1), last=r[-1],
                sma=change(x[-20:].mean(),x[-1]),
                rsi=100*gain/(gain+loss) if gain+loss else 50,
                macd=100*(ema(12)-ema(26))/x[-1],
                ytd=change(prices[end],x[-1]) if end else None)


def seasons(data,key,year):
    prices=data['btc' if key=='utc' else key]
    rows=[]
    for y in range(START[key],year+1):
        ds=dates(data,y,key,y==year)
        observed=[d for d in ds if d in prices]
        if observed != ds[:len(observed)] or (y<year and len(observed)!=8):
            raise ValueError(f'Gap inside {key} {y}')
        px=[prices[d] for d in observed]
        row=dict(y=y,days=ds,px=px,path=[change(px[0],p) for p in px],
                 ret=change(px[0],px[-1]) if len(px)==8 else None,
                 x=features(prices,y,ds[0],key in ('btc','utc')) if px else None,
                 macro=macro(data,y,ds[0]) if px else None)
        if px:
            row['daily']=[change(a,b) for a,b in zip(px,px[1:])]
        rows.append(row)
    return rows


def describe(rows):
    r=np.array([s['ret'] for s in rows])
    n=len(r)
    ups=int(sum(r>0))
    return dict(n=n,up=ups,down=int(sum(r<0)),mean=r.mean(),median=np.median(r),
                sd=r.std(ddof=1) if n>1 else None,lo=r.min(),hi=r.max())


def analyze(rows):
    s=describe(rows)
    r=np.array([a['ret'] for a in rows])
    n=len(r)
    # The sign test drops ties. Confidence interval for P(up) includes flats as non-wins.
    ci=binomtest(s['up'],n).proportion_ci(method='wilson')
    signs=s['up']+s['down']
    s.update(ci=[ci.low,ci.high],signP=binomtest(s['up'],signs).pvalue if signs else None,
             meanCI=list(t.interval(.95,n-1,loc=r.mean(),scale=s['sd']/np.sqrt(n))) if s['sd'] else None,
             trim=np.sort(r)[1:-1].mean(), best=rows[r.argmax()]['y'], worst=rows[r.argmin()]['y'])
    groups={}
    for a in rows:
        y=a['y']
        ytd=a['x']['ytd']
        rate=a['macro']['delta']
        tags=[str(y//10*10),'pre' if y<=2006 else 'gfc' if y<=2009 else 'post']
        if ytd is not None:
            tags.append('bull' if ytd>=0 else 'bear')
        if rate is not None:
            tags.append('hike' if rate>=.10 else 'cut' if rate<=-.10 else 'flat')
        for tag in tags:
            groups.setdefault(tag,[]).append(a)
    s['groups']={k:describe(v) for k,v in groups.items()}
    return s


def correlations(series):
    results=[]
    for a,b in [('nas','sp'),('nas','btc'),('sp','btc')]:
        x,y=[{s['y']:s['ret'] for s in series[k] if s['ret'] is not None} for k in (a,b)]
        years=sorted(x.keys() & y.keys())
        results.append(dict(a=a,b=b,n=len(years),start=years[0],
                            r=np.corrcoef([x[i] for i in years],[y[i] for i in years])[0,1]))
    return results
