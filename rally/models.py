"""Expanding-window model lab. Each row is one complete event, never a day."""
import numpy as np
from inspect import signature
from scipy.special import ndtr
from sklearn.ensemble import RandomForestRegressor, GradientBoostingRegressor
from sklearn.linear_model import Ridge, Lasso, LinearRegression, LogisticRegression
from sklearn.metrics import roc_auc_score
from .neural import mlp

FEATURES=('m5','m20','vol')
try:
    from xgboost import XGBRegressor
except (ImportError,OSError):
    XGBRegressor=None


def exact_stumps(x,y,q):
    """XGBoost squared-error objective, exact greedy depth-one trees.
    Portable fallback implementation. L2=2, min_child_weight=2, eta=.08.
    """
    fit=np.full(len(y),y.mean())
    forecast=np.full(len(q),y.mean())
    splits=[]
    for j in range(x.shape[1]):
        v=np.unique(x[:,j])
        for threshold in (v[:-1]+v[1:])/2:
            mask=x[:,j]<threshold
            if 2<=mask.sum()<=len(y)-2:
                splits.append((mask,q[:,j]<threshold))
    if not splits:
        return forecast
    a=np.array([s[0] for s in splits],float)
    nl=a.sum(1)
    nr=len(y)-nl
    for _ in range(24):
        g=fit-y
        gl=a@g
        gr=g.sum()-gl
        gain=.5*(gl**2/(nl+2)+gr**2/(nr+2)-g.sum()**2/(len(y)+2))
        i=gain.argmax()
        if gain[i]<=0:
            leaf=-g.sum()/(len(y)+2)
            fit+=.08*leaf
            forecast+=.08*leaf
        else:
            l,r=-gl[i]/(nl[i]+2),-gr[i]/(nr[i]+2)
            ma,mb=splits[i]
            fit+=.08*np.where(ma,l,r)
            forecast+=.08*np.where(mb,l,r)
    return forecast


def shapley(predictions):
    # All eight coalitions, averaged on the training background. Exact for 3 inputs.
    v=np.asarray(predictions[4:]).reshape(8,-1).mean(axis=1)
    phi=[]
    for i in (1,2,4):
        phi.append(sum((v[j|i]-v[j])*(1/3 if j.bit_count() in (0,2) else 1/6)
                       for j in range(8) if not j&i))
    if not np.isclose(v[0]+sum(phi),predictions[0],atol=2e-5):
        raise ArithmeticError('Shapley sum check failed')
    return dict(base=v[0],values=phi)


def predict(x,y,q,oof,explain=False):
    """Current forecast and three one-at-a-time sensitivity queries."""
    sd=x.std(axis=0)
    sd[sd<1e-8]=1
    z=(x-x.mean(0))/sd
    queries=(q-x.mean(0))/sd + np.vstack([np.zeros(3),np.eye(3)])
    if explain:
        background=[np.where([bool(i&j) for j in (1,2,4)],queries[0],z) for i in range(8)]
        queries=np.vstack([queries,*background])
    models=dict(linear=LinearRegression(),ridge=Ridge(alpha=10),lasso=Lasso(alpha=.2,max_iter=5000),
                forest=RandomForestRegressor(n_estimators=48,min_samples_leaf=3,max_depth=3,n_jobs=1,random_state=41),
                boost=GradientBoostingRegressor(n_estimators=30,max_depth=1,min_samples_leaf=2,
                                                 learning_rate=.06,random_state=41))
    if XGBRegressor is not None:
        models['xgb']=XGBRegressor(n_estimators=24,max_depth=1,tree_method='exact',n_jobs=1,
                                   min_child_weight=2,reg_lambda=2,learning_rate=.08,random_state=41,
                                   objective='reg:squarederror',base_score=float(y.mean()))
    r=dict(avg=np.repeat(y.mean(),len(queries)))
    for name,model in models.items():
        r[name]=model.fit(z,y).predict(queries).astype(float)
    r['stumps']=exact_stumps(z,y,queries)
    unscaled=queries*sd+x.mean(0)
    r['mlp'],direct=mlp(x,y,unscaled)
    residual=None
    if len(oof)>=5:
        # Each base forecast was saved BEFORE its own observed y became available.
        prev=np.array([p['r']['ridge'] for p in oof])
        rx=np.column_stack([x[-len(prev):],prev])
        ry=y[-len(prev):]-prev
        correction,residual=mlp(rx,ry,np.column_stack([unscaled,r['ridge']]))
        r['resid']=r['ridge']+correction
    p={'rate':np.repeat(float(np.mean(y>0)),len(queries))}
    if len(np.unique(y>0))==2:
        penalty={"alpha":1/.15} if "alpha" in signature(LogisticRegression).parameters else {"C":.15}
        p['logit']=LogisticRegression(**penalty,max_iter=500).fit(z,y>0).predict_proba(queries)[:,1]
    else:
        p['logit']=p['rate']
    # Explicit distributional approximation. No in-sample fitted residual calibration.
    for k,v in r.items():
        if k!='avg':
            p[k]=ndtr(v/max(y.std(ddof=1),1e-6))
    forecasts=dict(r={k:v[0] for k,v in r.items()},p={k:v[0] for k,v in p.items()})
    return forecasts,r,p,dict(mlp=direct,resid=residual)


def score(rows):
    if not rows:
        return {}
    y=np.array([s['actual'] for s in rows])
    b=(y>0).astype(int)
    result={}
    for k in rows[0]['r']:
        pred=np.array([s['r'][k] for s in rows])
        error=pred-y
        result[k]=dict(mae=np.abs(error).mean(),rmse=np.sqrt(np.mean(error**2)),
                       r2=1-error.dot(error)/sum((y-y.mean())**2) if np.ptp(y)>0 else None)
    for k in rows[0]['p']:
        p=np.array([s['p'][k] for s in rows])
        bins=[]
        for j in range(5):
            mask=np.minimum((p*5).astype(int),4)==j
            if mask.any():
                bins.append([j,int(mask.sum()),p[mask].mean(),b[mask].mean()])
        result.setdefault(k,{}).update(accuracy=np.mean((p>=.5)==b),brier=np.mean((p-b)**2),
            auc=roc_auc_score(b,p) if np.ptp(b)>0 else None,cal=bins,
            ece=sum(n*abs(prob-actual) for _,n,prob,actual in bins)/len(y))
    return result


def choose(dev):
    # Precommitted simple-model hurdle, never evaluated on holdout to choose a winner.
    if len(dev)<10:
        return 'avg','rate'
    stats=score(dev)
    base=stats['avg']
    contenders=[k for k,m in stats.items() if 'mae' in m and
                m['mae']<=.95*base['mae'] and m['rmse']<=base['rmse']]
    reg=min(contenders,key=lambda k:stats[k]['mae'],default='avg')
    prob=min((k for k in stats if 'brier' in stats[k]),key=lambda k:stats[k]['brier'])
    if stats[prob]['brier']>.95*stats['rate']['brier']:
        prob='rate'
    return reg,prob


def evaluate(series, crypto=False):
    past=[s for s in series if s['ret'] is not None]
    active=series[-1] if series[-1]['ret'] is None else None
    assert all(a['y']<b['y'] for a,b in zip(series,series[1:]))
    assert all(s['ret'] is not None for s in series[:-1])
    warm,hold=(5,4) if crypto else (12,12)
    assert len(past)>warm+5+hold
    x=np.array([[s['x'][k] for k in FEATURES] for s in past])
    y=np.array([s['ret'] for s in past])
    oof=[]
    for i in range(warm,len(y)):
        pred,_,_,_=predict(x[:i],y[:i],x[i],oof)
        oof.append(dict(y=past[i]['y'],through=past[i-1]['y'],actual=y[i],**pred))
    shared=[s for s in oof if 'resid' in s['r']]
    dev,test=shared[:-hold],shared[-hold:]
    reg,prob=choose(dev)
    result=dict(dev=score(dev),test=score(test),all=score(shared),
                reg=reg,prob=prob,cut=test[0]['y'],first=shared[0]['y'],n=len(shared),hold=hold,
                folds=oof,forecast=None,diagnostics=None)
    if active and active['x']:
        q=np.array([active['x'][k] for k in FEATURES])
        pred,r,p,diagnostics=predict(x,y,q,oof,explain=True)
        errors=np.array([s['actual']-s['r'][reg] for s in shared])
        value=pred['r'][reg]
        result['diagnostics']=diagnostics
        result['forecast']=dict(**pred,band=list(value+np.quantile(errors,[.1,.9])),
            shap={k:shapley(v) for k,v in r.items()},
            sensitivity={k:list(v[1:4]-v[0]) for k,v in r.items()},
            psensitivity={k:list(v[1:4]-v[0]) for k,v in p.items()})
    else:
        # Report a real final historical fold for diagnostics when D0 is pending.
        _,_,_,diag=predict(x[:-1],y[:-1],x[-1],oof[:-1])
        result['diagnostics']=diag
    return result
