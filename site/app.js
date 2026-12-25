'use strict';
const $=id=>document.getElementById(id), D=window.RALLY, A=D.assets;
// Keep the final path point identical to the unrounded label used by annual bars.
for(const series of Object.values(A)){
  for(const row of series.rows) if(row.ret!=null) row.path[7]=row.ret;
}
const names={nas:'NASDAQ',sp:'S&P 500',btc:'BITCOIN',utc:'BITCOIN'};
const tickers={nas:'COMP',sp:'SPX',btc:'₿',utc:'₿'};
const links={nas:'https://indexes.nasdaq.com/Index/Overview/COMP',sp:'https://www.spglobal.com/spdji/en/indices/equity/sp-500/',btc:'https://www.bitstamp.net/markets/btc/usd/',utc:'https://www.bitstamp.net/markets/btc/usd/'};
let ko=true, snow=!matchMedia('(prefers-reduced-motion: reduce)').matches;
try {ko=localStorage.getItem('santa-lang')!=='en';snow=snow&&localStorage.getItem('santa-snow')!=='off'}catch{}
let page='home', asset='nas', years=[D.year-1], sort='date', liveOnly=false, cross=D.year-1;
let subset='test', picked='resid', importance='ridge', graphMode={}, range={},modelGraph='resid';
const t=(a,b)=>ko?a:b, keys=['nas','sp','btc'];
const label=k=>({avg:t('과거 평균','Mean'),rate:t('과거 상승률','Base rate'),logit:t('로지스틱 회귀','Logistic'),linear:t('선형회귀','OLS'),ridge:'Ridge',lasso:'Lasso',forest:t('랜덤 포레스트','Random Forest'),boost:t('그래디언트 부스팅','Gradient Boosting'),stumps:t('XGB 방식 · 자체 구현','XGB-style · custom'),xgb:'XGBoost',mlp:'MLP',resid:'Ridge + MLP'})[k];
const num=(n,d=2)=>n==null?'—':n.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const pct=(n,d=2,signed=true)=>n==null?'—':(signed&&n>0?'+':'')+num(n,d)+'%';
const prob=n=>pct(n*100,1,false), pp=n=>num(n)+'%p', yr=y=>`${y}–${y+1}`;
const colour=n=>n>0?'positive':n<0?'negative':'', ret=n=>`<span class="${colour(n)}">${pct(n)}</span>`;
const money=(k,n)=>n==null?'—':(k==='btc'||k==='utc'?'$':'')+num(n,n<1?5:2);
const short=d=>d.slice(5).replace('-','/'), interval=b=>b.map(n=>pct(n)).join(' ~ ');
const svg=(paths,w=17)=>`<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const arrow=svg('<path d="M4 12h16m-6-6 6 6-6 6"/>',16);
const flake=svg('<path d="M12 1v22M2.5 6.5l19 11m-19 0 19-11M9 4l3 3 3-3M9 20l3-3 3 3M4 10l4-1-1-4m13 9-4 1 1 4m-13-5 4 1-1 4m13-9-4-1 1-4"/>',18);
const btn=(action,v,txt,css='',on=false)=>`<button data-do="${action}" data-v="${v}" class="${css}${on?' active':''}"${on?' aria-pressed="true"':''}>${txt}</button>`;
const sw=(a,opts,s)=>`<div class="switch">${opts.map(([v,l])=>btn(a,v,l,'',v===s)).join('')}</div>`;
const sel=(a,opts,s,title)=>`<select aria-label="${title}" data-change="${a}">${opts.map(([v,l])=>`<option value="${v}" ${s==v?'selected':''}>${l}</option>`).join('')}</select>`;
const tab=(cols,rows)=>`<div class="scroll"><table><thead><tr>${cols.map(v=>`<th>${v}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr class="${row.css||''}">${row.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const measures=items=>`<div class="measure">${items.map(([a,b,cls])=>`<div><span>${a}</span><b class="${cls||''}">${b}</b></div>`).join('')}</div>`;
const gold='#edc887', green='#43d6a0', red='#ff747e', blue='#88bcff', colors=[gold,blue,'#d0a5ff','#58d5c8'];
const legend=items=>`<div class="legend">${items.map(([a,c])=>`<span><i class="dot" style="background:${c}"></i>${a}</span>`).join('')}</div>`;
const dotLabels=()=>legend([[t('상승','Gain'),green],[t('하락','Loss'),red]]);
const plots=[];
function chart(config,full=true){
  const id=plots.push(config)-1;
  return `<div class="chart ${full?'full':''}" data-chart="${id}" id="plot${id}"></div>`;
}
function paint(){
  plots.forEach(({labels,lines,bars,avg,suffix='%',tips,action,highlight,desc},i)=>{
    const el=$('plot'+i), w=el.clientWidth,h=el.clientHeight;
    if(!w||!labels.length)return;
    const wide=w>600, top=13, left=wide?51:38, bottom=h-26, right=w-(bars?6:20);
    const values=bars||lines.flatMap(l=>l.v).filter(Number.isFinite);
    const lo=Math.min(0,...values),hi=Math.max(.001,...values);
    const raw=(hi-lo)/4, power=10**Math.floor(Math.log10(raw));
    const step=([1,1.5,2,2.5,3,4,5,6,8,10].find(n=>n*power>=raw)||10)*power;
    const low=Math.floor(lo/step)*step,high=Math.ceil(hi/step)*step;
    const y=n=>bottom-(n-low)/(high-low)*(bottom-top);
    const gap=(right-left)/(bars?labels.length:Math.max(1,labels.length-1));
    const x=j=>left+gap*(j+(bars?.5:0));
    let s=`<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="group" aria-label="${desc}">`;
    for(let tick=low;tick<=high+.001*step;tick+=step){
      const gy=y(tick),zero=Math.abs(tick)<step*1e-4;
      s+=`<line x1="${left}" x2="${right}" y1="${gy}" y2="${gy}" stroke="${zero?'#455a72':'#23354a'}" stroke-dasharray="${zero?'0':'3 4'}"/><text x="${left-7}" y="${gy+4}" text-anchor="end">${Number(tick.toFixed(3))}${suffix}</text>`;
    }
    if(bars){
      const bw=Math.min(35,gap*.68);
      bars.forEach((v,j)=>{
        s+=`<rect x="${x(j)-bw/2}" y="${Math.min(y(0),y(v))}" width="${bw}" height="${Math.max(1,Math.abs(y(0)-y(v)))}" rx="${Math.min(2,bw*.23)}" fill="${v>0?green:v<0?red:'#9aaabd'}" ${highlight?.includes(action?.[j])?'stroke="#fff1ce" stroke-width="1.8"':''}/>`;
      });
      if(avg!=null)s+=`<path d="M${left} ${y(avg)}H${right}" stroke="${gold}" stroke-dasharray="5 5" opacity=".8"/>`;
    }else{
      for(const l of lines){
        const pairs=l.v.map((v,j)=>Number.isFinite(v)?[x(j),y(v)]:null).filter(Boolean);
        s+=`<polyline points="${pairs.join(' ')}" fill="none" stroke="${l.c}" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round" ${l.dash?'stroke-dasharray="5 5"':''}/>`;
        if(labels.length<24||pairs.length<3)s+=pairs.map(p=>`<circle cx="${p[0]}" cy="${p[1]}" r="3.3" fill="${l.c}" stroke="#0b1726"/>`).join('');
      }
    }
    let last=-1e6,spacing=wide?52:36;
    labels.forEach((v,j)=>{
      const tx=x(j),end=j===labels.length-1;
      if(end||(tx-last>=spacing&&x(labels.length-1)-tx>=spacing)){
        s+=`<text x="${tx}" text-anchor="${end&&bars?'end':j===0&&bars?'start':'middle'}" y="${h-5}">${v}</text>`;last=tx;
      }
      const a=Math.max(0,tx-gap/2),b=Math.min(w,tx+gap/2);
      s+=`<rect class="hit" data-index="${j}" tabindex="0" role="${action?'button':'img'}" aria-label="${tips[j].replace(/<[^>]+>/g,' ')}" x="${a}" width="${b-a}" height="${bottom+3}"/>`;
    });
    el.innerHTML=s+'</svg>';
  });
}
const tip=$('tip');
function showTip(e){
  const hit=e.target.closest?.('.hit');
  if(!hit){tip.hidden=true;return}
  const chart=plots[hit.closest('[data-chart]').dataset.chart];
  tip.innerHTML=chart.tips[+hit.dataset.index];
  tip.hidden=false;
  const r=hit.getBoundingClientRect(),x=e.clientX||r.x+r.width/2,y=e.clientY||r.y;
  tip.style.left=Math.max(6,Math.min(innerWidth-tip.offsetWidth-7,x+14))+'px';
  tip.style.top=Math.max(6,Math.min(innerHeight-tip.offsetHeight-6,y-tip.offsetHeight-12))+'px';
}
const hideTip=()=>tip.hidden=true;
document.addEventListener('pointermove',showTip);
document.addEventListener('focusin',showTip);
document.addEventListener('focusout',hideTip);
addEventListener('scroll',hideTip,{passive:true});
addEventListener('resize',()=>requestAnimationFrame(paint));
function barsFor(k,rows,mean,full){
  return chart({bars:rows.map(s=>s.ret),labels:rows.map(s=>s.y),avg:mean,asset:k,
    tips:rows.map(s=>`<b>${yr(s.y)}</b>${t('수익률','Return')} &nbsp; ${ret(s.ret)}<br>${t('평균 대비','vs mean')} &nbsp; ${pp(s.ret-mean)}`),
    action:rows.map(s=>s.y),highlight:full?years:[],desc:t('시즌별 수익률','Returns by season')},full);
}
function linesFor(labels,lines,title,suffix='%',tips=null,full=true){
  return chart({labels,lines,desc:title,suffix,tips:labels.map((d,i)=>`<b>${tips?.[i]??d}</b>`+lines.map(l=>`<div><span style="color:${l.c}">${l.name}</span><span>${l.v[i]==null?'—':suffix==='%'?pct(l.v[i]):num(l.v[i],4)}</span></div>`).join(''))},full);
}
function seriesGraph(k,folds,method,full){
  const data=[{name:t('실제 수익률','Actual'),c:blue,v:folds.map(s=>s.actual)},
    {name:label(method),c:gold,v:folds.map(s=>s.r[method])}];
  if(method==='resid')data.push({name:'Ridge',c:'#d0a5ff',v:folds.map(s=>s.r.ridge),dash:true});
  return legend(data.map(l=>[l.name,l.c]))+linesFor(folds.map(s=>s.y),data,t('실제와 예측','Actual vs forecast'),'%',folds.map(s=>yr(s.y)),full);
}
function header(){
  document.documentElement.lang=ko?'ko':'en';
  document.title='Santa Rally AI · '+yr(D.year);
  const tabs=[['home',t('시장 개요','Overview')],['history',t('연도별 탐색','History')],['lab',t('모델 실험실','Model lab')]];
  $('nav').innerHTML=tabs.map(([v,l])=>btn('page',v,l,'',v===page)).join('');
  $('controls').innerHTML=`<button data-do="snow" title="${t('눈 효과 켜기 / 끄기','Toggle snowfall')}" aria-pressed="${snow}" class="${snow?'active':''}">${flake}</button><span class="divider"></span>${btn('lang','ko','KO','',ko)}${btn('lang','en','EN','',!ko)}`;
  document.querySelector('.snow').classList.toggle('off',!snow);
  const r=A.nas.rows.at(-1),n=r.path.length-1;
  $('hero').classList.toggle('compact',page!=='home');
  $('intro').innerHTML=page==='home'?`<div class="eyebrow">${yr(D.year)} &nbsp; ${t('산타랠리 시즌','SANTA SEASON')}</div><h1>Santa Rally <i>AI</i></h1>
  <p>${t('연말 5거래일과 새해 2거래일, 세 자산의 상승 가능성을 분석합니다.','Seven trading sessions across three markets. One year-end study.')}</p>
  <div class="live"><i></i>${n<1?t('시작 전','Upcoming'):n===7?t('시즌 종료','Complete'):t('진행 중','In progress')+' · '+n+'/7'+t(' 거래일',' sessions')}<span>${r.days[1].replaceAll('-','.')} – ${r.days[7].replaceAll('-','.')}</span></div>`:
  `<div class="eyebrow">SANTA RALLY AI &nbsp; / &nbsp; ${yr(D.year)}</div><h1>${tabs.find(v=>v[0]===page)[1]}</h1>`;
}
function assetBar(){
  return `<div class="between assetbar"><div class="tools">${keys.map(k=>btn('asset',k,names[k],'pill',k===asset||(k==='btc'&&asset==='utc'))).join('')}</div>
  ${asset==='btc'||asset==='utc'?sw('asset',[['btc',t('미국 거래일','US sessions')],['utc',t('UTC 달력일','UTC days')]],asset):''}</div>`;
}
function annual(k){
  const {rows,stats:s,model:m,rest}=A[k], r=rows.at(-1),f=m.forecast,n=r.path.length-1;
  const mode=graphMode[k]||'bars',span=range[k]||'all';
  const chosen=rows.filter(z=>z.ret!=null).slice(span==='all'?0:-Number(span));
  const signal=f?.p[m.prob],mean=f?.r[m.reg],last=r.path.at(-1);
  let graph=mode==='bars'?barsFor(k,chosen,s.mean,false):
    seriesGraph(k,m.folds.filter(a=>a.y>=m.first).slice(span==='all'?0:-Number(span)),m.reg,false);
  const market=k==='nas'?'Nasdaq Composite':k==='sp'?'S&P 500 Index':'BTC / USD';
  const rate=metric(t('시즌 상승 확률','P(positive season)'),signal!=null?prob(signal):'—','gold');
  const gain=metric(t('예상 수익률','Expected return'),pct(mean),colour(mean));
  const band=metric(t('예상 범위 · 10~90%','Range · P10–P90'),f?interval(f.band):'—','band');
  return `<article class="panel asset">
    <div class="between assethead"><div class="ticker"><span class="symbol ${k}">${tickers[k]}</span><div><b>${names[k]}</b><small>${market} · ${s.n}${t('시즌',' seasons')}</small></div></div>
    <div class="quote"><div class="flex">${r.px?.length?`<span class="price">${money(k,r.px.at(-1))}</span>`:k==='btc'?btn('quote',k,t('시세 확인','View quote')+' ↗','textbtn'):`<a href="${links[k]}" target="_blank" rel="noopener noreferrer">${t('공식 시세','Index quote')} ↗</a>`}<strong>${ret(last)}</strong></div>
    <small>${n>=0?r.days[n]:r.days[0]} · ${t('시즌 누적 실측','Observed to date')}</small></div></div>
    <div class="metrics">${rate}${gain}${band}${metric(t('과거 상승 비율','Historical win rate'),prob(s.up/s.n))}${metric(t('역사적 평균','Historical mean'),pct(s.mean),colour(s.mean))}</div>
    <div class="assetgraph">
      <div class="between graphhead"><div class="flex">${sw('plot-'+k,[['bars',t('연도별 수익률','Annual returns')],['pred',t('실제 vs 예측','Actual vs predicted')]],mode)}
      ${mode==='bars'?legend([[t('상승','Up'),green],[t('하락','Down'),red],[t('전체 평균','All-time mean'),gold]]):''}</div>
      ${sw('span-'+k,[['10',t('10년','10Y')],['20',t('20년','20Y')],['all',t('전체','All')]],span)}</div>${graph}
      <p class="notice">${f?t('시작 전 예측','Pre-season forecast')+' · '+label(m.reg)+' / '+label(m.prob)+' &nbsp; · &nbsp; '+t('비상승 확률 ','P(non-gain) ')+prob(1-signal):t('이번 시즌 예측 없음','No open forecast')}
      ${rest?` &nbsp; · &nbsp; ${t('남은 ','Remaining ')}${7-n}${t('일의 과거 평균 ',' sessions, historical mean ')}${ret(rest.mean)}`:''}</p>
      ${k==='btc'?`<p class="notice"><strong>${t('소표본 주의','Small sample')}</strong> · ${t('중앙값','Median')} ${pct(s.median)} · ${t('큰 상승 몇 번이 평균을 높였습니다.','Large gains pull up the mean.')}</p>`:''}
    </div>
    <div class="cardfoot"><div class="strip"><span>${t('방향 정확도','Accuracy')} <b>${prob(m.test[m.prob].accuracy)}</b></span><span>MAE <b>${pp(m.test[m.reg].mae)}</b></span><span>${t('잔차 MLP 적용 전후','Residual MLP')} <b>${num(m.test.ridge.mae)} → ${pp(m.test.resid.mae)}</b></span><span>n = ${m.hold}</span></div><div class="tools">${btn('explore',k,t('시즌 탐색','Explore')+arrow)}${btn('model',k,t('모델 분석','Model lab')+arrow)}</div></div>
  </article>`;
}
function metric(a,b,cls=''){return `<div class="metric"><span>${a}</span><b class="${cls}">${b}</b></div>`}
function home(){
  return `<div class="rowtop"><h2>${t('자산별 전망','Market outlook')}</h2><div class="tools"><span class="hint">${t('업데이트','Updated')} ${D.built.slice(0,16).replace('T',' ')} UTC</span>${btn('about','',t('예측 기준과 출처','Methods & sources')+' ↗','textbtn')}</div></div>`+
    keys.map(annual).join('')+crossSection();
}

function paths(config,displayDays){
  const lines=config.filter(v=>v.r?.path.length).map(({name,r},i)=>({name,c:colors[i],v:r.path}));
  if(!lines.length)return t('관측 전','Awaiting observations');
  return legend(lines.map(l=>[l.name,l.c]))+linesFor(Array.from({length:8},(_,i)=>displayDays?short(displayDays[i]):'D'+i),lines,t('일별 누적 수익률','Cumulative path'));
}
function crossSection(){
  const options=A.sp.rows.toReversed().map(r=>[r.y,yr(r.y)]);
  const series=keys.map(k=>({k,name:names[k],r:A[k].rows.find(s=>s.y===cross)}));
  const body=series.map(({name,k,r})=>[name,r?money(k,r.px?.[0]):'—',r?money(k,r.px?.at(-1)):'—',ret(r?.path.at(-1)),r?.ret!=null?pp(r.ret-A[k].stats.mean):'—']);
  return `<section class="panel" id="cross"><div class="between"><h3>${t('같은 시즌, 세 자산 비교','One season across markets')}</h3>
    ${sel('cross',options,cross,t('비교 시즌','Comparison season'))}</div>${paths(series,series[1].r.days)}
    ${tab([t('미국 거래일 기준','US sessions'),t('기준 종가','Base close'),t('마지막 종가','Latest close'),t('누적 수익률','Cumulative'),t('역대 평균 대비','vs mean')],body)}
    <p class="hint">${t('각 시즌 직전 종가를 0%로 놓았습니다. 비트코인은 미국 거래일과 같은 날짜의 UTC 종가를 써서 마감 시각이 다릅니다.','Every line starts at zero. Bitcoin uses UTC closes on matching US dates, at a different hour.')} ${priceNote()}</p>
    <hr class="rule"><h4>${t('공통 시즌 최종 수익률의 피어슨 상관계수','Correlation of matched final returns')}</h4>
    ${measures(D.corr.map(c=>[names[c.a]+' × '+names[c.b],num(c.r,3)+' <small>n = '+c.n+'</small>']))}</section>`;
}
function priceNote(){
  return D.private?'':t('공개판에서 재배포가 제한되는 종가는 — 로 표시합니다.','Dashes mark unavailable or restricted closes.');
}
function marketTable(s){
  const titles={bull:t('연초 대비 상승·보합','YTD ≥ 0'),bear:t('연초 대비 하락','YTD < 0'),pre:t('위기 전 · ~2006','Before · through 2006'),gfc:t('금융위기 · 2007–09','Crisis · 2007–09'),post:t('위기 후 · 2010~','After · 2010 onward'),hike:t('금리 상승','Rates up'),cut:t('금리 하락','Rates down'),flat:t('금리 유지','Rates stable')};
  const cols=[t('시기·환경','Regime'),t('시즌 수','Seasons'),t('상승 비율','Win rate'),t('평균','Mean'),t('중앙값','Median'),t('표준편차','Std dev')];
  const rows=Object.entries(s.groups).map(([k,v])=>[titles[k]||k+t('년대','s'),v.n,prob(v.up/v.n),ret(v.mean),ret(v.median),pct(v.sd,2,false)]);
  return tab(cols,rows)+`<p class="hint">${t('상승장·하락장은 기준일까지의 연초 대비 등락 부호로 구분했습니다. 금리 환경은 8월과 11월의 유효 연방기금금리 월평균 차이가 ±0.10%p 이상인 경우입니다. 해당 값이 없는 시즌은 그 그룹에서만 제외합니다.','Bull and bear use the sign of the pre-event YTD return. A change of at least ±0.10 pp in the effective federal funds rate between August and November defines a rate move. Each breakdown omits missing values.')}</p>`;
}
function selectedPanel(k){
  const a=A[k],chosen=years.map(y=>a.rows.find(r=>r.y===y)).filter(Boolean),r=chosen[0];
  const choices=a.rows.toReversed().filter(z=>!liveOnly||z.y>=1957).map(z=>[z.y,yr(z.y)]);
  const end=r.path.length-1;
  const status=v=>v.ret==null?t('미완료','Open'):v.ret>0?t('상승','Up'):v.ret<0?t('하락','Down'):t('보합','Flat');
  const compare=chosen.map(z=>[yr(z.y),status(z),short(z.days[0])+' → '+(z.path.length?short(z.days[z.path.length-1]):'—'),money(k,z.px?.[0]),money(k,z.px?.at(-1)),ret(z.path.at(-1)),z.ret==null?'—':pp(z.ret-a.stats.mean)]);
  const dayRows=r.days.map((d,i)=>['D'+i,d,money(k,r.px?.[i]),i>0&&i<=end?ret(((100+r.path[i])/(100+r.path[i-1])-1)*100):'—',ret(r.path[i])]);
  const extras=r.bars?.some(Boolean)?tab([t('날짜','Date'),t('시가','Open'),t('고가','High'),t('저가','Low'),t('종가','Close'),t('거래량','Volume')],r.bars.flatMap((b,i)=>b?[[r.days[i],...b.map((v,j)=>num(v,j===4?0:2))]]:[])):'';
  return `<section class="panel" id="detail"><div class="between"><h3>${t('시즌 상세 비교','Compare seasons')}</h3>
    <div class="tools">${sel('year',choices,r.y,t('기준 시즌','Primary season'))}${sel('add',[['',t('＋ 비교 추가','＋ Compare')],...choices.filter(([y])=>!years.includes(y))],'',t('비교 시즌 추가','Add a season'))}</div></div>
    <div class="tools" style="margin-top:15px">${chosen.map((z,i)=>btn('remove',z.y,yr(z.y)+(chosen.length>1?' ×':''),'pill',i===0)).join('')}<small>${t('최대 4개 · D0는 직전 종가','Up to four · D0 is the prior close')}</small></div>
    ${paths(chosen.map(z=>({name:yr(z.y),r:z})))}
    ${tab([t('시즌','Season'),t('상태','Status'),t('기준일 → 최종일','Base → latest'),t('시작 종가','Base close'),t('마지막 종가','Last close'),t('누적 수익률','Cumulative'),t('전체 평균 대비','vs full mean')],compare)}
    <p class="hint">${priceNote()} <a class="link" href="${links[k]}" target="_blank" rel="noopener">${t('시장 시세','Market quote')} ↗</a></p>
    <details open><summary>${yr(r.y)} · ${t('날짜별 종가와 등락률','Daily record')}</summary>
    ${tab([t('순서','Step'),t('날짜','Date'),t('종가','Close'),t('직전 관측일 대비','Since last point'),t('누적','Cumulative')],dayRows)}
    <p class="hint">${k==='sp'&&r.y<1957?t('공식 출범 전 소급 기록입니다.','Reconstructed pre-launch history.'):''}${k==='btc'?t('미국 증시 휴장일의 비트코인 변동은 다음 관측치에 합산됩니다.','Bitcoin moves over exchange holidays carry into the next observation.'):''}</p></details>
    ${extras?`<details><summary>${t('추가 시세','Supplementary OHLCV')} · ${k==='btc'||k==='utc'?'Bitstamp':'Yahoo Finance'}</summary>${extras}<p class="hint">${t('실제 자료가 있는 날짜에만 표시합니다. 거래소별 종가는 분석 기준 시세와 다를 수 있습니다.','Available sessions only. Venue closes may differ from the prices used in the study.')}</p></details>`:''}
    ${r.x&&r.macro?`<details><summary>${t('시즌 직전 시장 상황','Pre-season context')}</summary>
    ${measures([[t('직전 1일','Last day'),pct(r.x.last)],[t('20일 평균 대비','vs 20-day SMA'),pct(r.x.sma)],['RSI (14)',num(r.x.rsi)],['MACD / P',pct(r.x.macd)],['YTD',pct(r.x.ytd)],['VIX',num(r.macro.vix)],[t('연방기금금리','Fed funds'),pct(r.macro.rate,2,false)],[t('소비자물가 전년비','CPI YoY'),pct(r.macro.inflation)],[t('미 국채 10년','US 10Y'),pct(r.macro.ten,2,false)],[t('미국 광의 달러지수','Broad USD'),num(r.macro.usd)]])}
    <p class="hint">${t('공표 시차를 둔 사후 비교용 자료입니다. 거시변수는 모델에 넣지 않았습니다.','Lagged descriptive series. Macro variables are excluded from model inputs.')}</p></details>`:''}
    </section>`;
}
function history(){
  const {rows,stats:s}=A[asset];
  const order=rows.filter(z=>z.ret!=null&&(!liveOnly||z.y>=1957)).sort((a,b)=>sort==='date'?a.y-b.y:sort==='top'?b.ret-a.ret:a.ret-b.ret);
  const mean=order.reduce((a,b)=>a+b.ret,0)/order.length;
  const subtitle=asset==='sp'?t('1950~1956년은 지수 출범 전 소급 자료입니다. 필터는 막대그래프와 연도 선택에 적용됩니다.','1950–56 is reconstructed history. The filter applies to bars and year selection.'):asset==='utc'?t('비트코인 UTC 12월 27일~1월 2일, 기준은 12월 26일 종가입니다.','UTC December 27–January 2, based on the December 26 close.'):t('미국 증시 12월 마지막 5거래일과 1월 첫 2거래일을 연결합니다.','Final five US sessions of December and first two of January.');
  return assetBar()+`<section class="panel"><div class="between"><h3>${t('연도별 산타랠리 수익률','Annual Santa returns')}</h3>
  <div class="tools">${asset==='sp'?btn('after','',t('1957년 출범 이후','Since launch'),'pill',liveOnly):''}
  ${sel('sort',[['date',t('연도순','Chronological')],['top',t('수익률 높은 순','Highest first')],['bottom',t('수익률 낮은 순','Lowest first')]],sort,t('정렬','Sort'))}</div></div>
  <p class="notice">${subtitle}</p>
  ${barsFor(asset,order,mean,true)}
  <div class="between">${dotLabels()}<span class="hint">${t('막대를 눌러 선택','Select a bar')} · ${t('표시 구간 평균','Visible mean')} <b class="gold">${pct(mean)}</b></span></div>
  </section>`+selectedPanel(asset)+`<section class="panel"><h3>${t('전체 표본 통계','Full sample')} · ${s.n}${t('시즌',' seasons')}</h3>
  ${measures([[t('상승 / 하락','Gains / losses'),s.up+' / '+s.down],[t('상승 비율','Win rate'),prob(s.up/s.n)],[t('하락 비율','Loss rate'),prob(s.down/s.n)],[t('평균','Mean'),pct(s.mean)],[t('중앙값','Median'),pct(s.median)],[t('표준편차','Std dev'),pct(s.sd,2,false)]])}
  ${measures([[t('최대 상승','Largest gain')+' · '+yr(s.best),pct(s.hi),'positive'],[t('최대 하락','Largest loss')+' · '+yr(s.worst),pct(s.lo),'negative'],[t('양 끝 한 시즌씩 제외한 평균','Mean without both extremes'),pct(s.trim)]])}
  <p class="copy">${t('상승 비율의 95% 윌슨 구간','Wilson 95% interval for win rate')} <b>${s.ci.map(prob).join(' ~ ')}</b> · ${t('평균의 95% t 구간','95% t interval for mean')} <b>${interval(s.meanCI)}</b> · ${t('양측 부호검정','Two-sided sign test')} p ${s.signP<.0001?'&lt; 0.0001':'= '+num(s.signP,4)}</p>
  <p class="notice">${t('독립적인 시즌을 가정하고 상승 확률 50%를 검정합니다. 일반 거래일과의 차이는 검정하지 않았습니다. 꼬리가 두껍거나 표본이 작으면 평균의 신뢰구간은 부정확할 수 있습니다.','The sign test compares independent seasons to a 50% win rate. It does not compare ordinary market weeks. Small samples and extreme tails weaken the mean interval.')}</p>
  <hr class="rule"><h3>${t('10년 단위 · 시장 환경별 분석','Decades and market regimes')}</h3>${marketTable(s)}</section>`+crossSection();
}
function scores(m){
  const set=m[subset],rows=Object.entries(set).map(([k,v])=>{
    const row=[label(k),num(v.mae,3),num(v.rmse,3),num(v.r2,3),v.accuracy!=null?prob(v.accuracy):'—',num(v.brier,3),num(v.auc,3),num(v.ece,3)];
    if([m.reg,m.prob].includes(k))row.css='focused';
    return row;
  });
  const v=set[picked]||set.resid;
  return `<section class="panel"><div class="between"><h3>${t('모델 비교','Performance')}</h3>
    ${sw('subset',[['test',t('최종 시험','Holdout')],['dev',t('선택 구간','Development')],['all',t('전체 검증','All folds')]],subset)}</div>
    <p class="notice">${subset==='test'?m.cut:m.first}–${subset==='dev'?m.cut-1:m.folds.at(-1).y} · n = ${subset==='test'?m.hold:subset==='dev'?m.n-m.hold:m.n} · ${t('금색 행은 사전 선택한 모델입니다. MAE와 RMSE의 단위는 %p입니다.','Gold rows indicate preselected models. MAE and RMSE use percentage points.')}</p>
    ${tab([t('모델','Model'),'MAE ↓','RMSE ↓','R² ↑',t('정확도','Accuracy'),'Brier ↓','AUC ↑','ECE ↓'],rows)}
    <p class="hint">${t('정확도는 상승 확률 50% 이상을 상승으로 판정합니다. 회귀 모델의 확률은 훈련 수익률의 표준편차를 쓴 정규 근사입니다. 음수 R²는 시험 구간 평균을 사후에 알았을 때보다 제곱오차가 크다는 뜻입니다.','Accuracy uses a 50% cutoff. Regression probabilities assume normal returns with the training sample SD. Negative R² indicates larger squared errors than using the evaluation mean in hindsight.')}</p>
    <hr class="rule"><div class="between"><h3>${t('확률 보정 점검','Probability calibration')}</h3>${sel('cal',Object.entries(set).filter(([,v])=>v.cal).map(([k])=>[k,label(k)]),picked,t('확률 모델','Probability model'))}</div>
    ${tab([t('예측 구간','Bin'),t('표본','Count'),t('평균 예측 확률','Mean probability'),t('실제 상승 비율','Observed win rate')],v.cal.map(([j,n,p,b])=>[j*20+'–'+(j+1)*20+'%',n,prob(p),prob(b)]))}
    <p class="hint">${t('비어 있는 구간은 생략합니다. ECE는 예측과 실제 상승률 차이의 표본 가중 평균입니다.','Only occupied bins are shown. ECE weights the absolute calibration gap by bin count.')}</p>
    </section>`;
}
function neural(m){
  const d=m.diagnostics.resid,c=d.curve,b=c[d.best-1],ticks=c.map((_,i)=>i+1);
  const lines=[{name:t('훈련 손실','Training MSE'),v:c.map(a=>a[0]),c:blue},{name:t('검증 손실','Validation MSE'),v:c.map(a=>a[1]),c:gold}];
  const grad=[{name:t('전체','Global'),v:c.map(a=>a[2]),c:green},{name:t('은닉층','Hidden'),v:c.map(a=>a[3]),c:blue},{name:t('출력층','Output'),v:c.map(a=>a[4]),c:gold}];
  return `<section class="panel"><h3>${t('잔차 신경망 학습 기록','Residual network training')} · ${m.forecast?D.year:m.folds.at(-1).y}</h3>
    <p class="notice">${t('Ridge가 해당 시즌을 보기 전에 예측한 값과 실제 수익률의 차이를 학습합니다.','The network learns the gap between actual returns and Ridge forecasts made before each season.')}</p>
    <div class="measure"><div><span>${t('입력 → 은닉 → 출력','Input → hidden → output')}</span><b>4 → 4 → 1</b></div><div><span>${t('훈련 / 검증','Train / validation')}</span><b>${d.train} / ${d.val}</b></div><div><span>${t('최적 / 종료 epoch','Best / stopped epoch')}</span><b>${d.best} / ${c.length}</b></div><div><span>${t('최적 시점 훈련 / 검증 손실','Train / validation MSE at best')}</span><b>${num(b[0],3)} / ${num(b[1],3)}</b></div></div>
    <div class="grid2"><div>${legend(lines.map(l=>[l.name,l.c]))}${linesFor(ticks,lines,t('학습 손실','Loss'),'',ticks.map(i=>'Epoch '+i),false)}</div>
    <div>${legend(grad.map(l=>[l.name,l.c]))}${linesFor(ticks,grad,t('그래디언트 L2 노름','Gradient L2 norm'),'',ticks.map(i=>'Epoch '+i),false)}</div></div>
    <p class="notice">${t('클리핑 전 전체 그래디언트 크기','Global gradient before clipping')} ${num(Math.min(...grad[0].v),4)} ~ ${num(Math.max(...grad[0].v),4)} · &lt;10⁻⁶ ${d.tiny}${t('회',' steps')} · &gt;5 ${d.clipped}${t('회',' steps')}. ${d.gap?t('훈련 손실이 더 내려가는 동안 검증 손실이 올라 과적합 신호가 나타났습니다.','Training loss fell as validation loss rose, suggesting overfitting.'):''}</p>
    <details><summary>${t('역전파와 조기 종료 과정','Backpropagation and early stopping')}</summary>
    <p class="copy">${t('세 시장 특성과 Ridge의 사전 예측값을 입력합니다. 은닉층에 tanh를 적용하고 선형 출력으로 표준화 잔차를 예측합니다. PyTorch가 평균제곱오차를 출력층부터 역으로 미분합니다. 그래디언트의 전체 L2 크기를 기록하고 5에서 제한한 뒤 Adam으로 갱신합니다. 학습률 0.01, 가중치 감쇠 0.005, 최대 120회입니다. 마지막 약 20%를 검증에만 쓰고 12회 연속 개선이 없으면 최적 가중치로 돌아갑니다. 크기 임계값은 경고용이며 소실·폭발의 확정 진단은 아닙니다.','Inputs are three pre-event features and the earlier Ridge prediction. A tanh hidden layer maps to a linear standardized residual. PyTorch differentiates MSE from output back to inputs, logs L2 norms, clips at 5 and applies Adam with learning rate 0.01 and weight decay 0.005. At most 120 epochs. The trailing ~20% validates the network. Restore the best weights after 12 epochs without improvement. Thresholds are warnings, not definitive diagnoses.')}</p></details></section>`;
}

function lab(){
  const {model:m,rows}=A[asset],f=m.forecast,r=rows.at(-1);
  const delta=m.test.ridge.mae-m.test.resid.mae;
  const regressors=Object.keys(m.test).filter(k=>m.test[k].mae!=null);
  const features=[t('직전 5일 수익률','5-day momentum'),t('직전 20일 수익률','20-day momentum'),t('20일 일간 변동성','20-day volatility')];
  return assetBar()+`<section class="panel"><div class="between"><h3>${t('시즌별 순차 검증','Walk-forward validation')}</h3>${btn('about','',t('검증 방법','Methodology')+' ↗','textbtn')}</div>
  <p class="notice">${t('수익률 모델','Return model')} <b class="gold">${label(m.reg)}</b> · ${t('확률 모델','Probability model')} <b class="gold">${label(m.prob)}</b> · ${t('최종 시험','Holdout')} ${m.cut}–${m.folds.at(-1).y} (n = ${m.hold})</p>
  <div class="measure">
  <div><span>Ridge MAE</span><b>${pp(m.test.ridge.mae)}</b></div>
  <div><span>Ridge + MLP MAE</span><b>${pp(m.test.resid.mae)}</b></div>
  <div><span>${delta>0?t('평균 오차 감소','MAE reduction'):t('평균 오차 증가','MAE increase')}</span><b class="${colour(delta)}">${pp(Math.abs(delta))}</b></div>
  <div><span>${t('과거 평균 MAE','Mean baseline MAE')}</span><b>${pp(m.test.avg.mae)}</b></div></div>
  <p class="copy">${m.hold===4?t('시험 시즌이 4개뿐입니다. 한 번의 적중으로 정확도가 25%p 달라집니다. 모델 선택 구간도 짧아 과거 평균과 상승 비율을 사용합니다.','There are just four test seasons. One prediction shifts accuracy by 25 percentage points. Limited development data keeps the historical baselines in use.'):m.test.avg.mae<m.test[m.reg].mae?t('최종 시험에서 과거 평균의 오차가 더 작았습니다. 사전에 정한 모델을 유지해 시험 결과를 보고 모델을 바꾸는 편향을 피했습니다.','The historical mean had lower test error. The model was fixed before testing to avoid picking a winner in hindsight.'):t('최종 시험에서 선택 모델이 과거 평균보다 작은 오차를 보였습니다.','The chosen model matched or beat the mean on test MAE.')}</p>
  <hr class="rule"><div class="between"><h3>${t('실제와 사전 예측','Actual and pre-season forecasts')}</h3>${sel('modelGraph',regressors.map(k=>[k,label(k)]),modelGraph,t('그래프 모델','Chart model'))}</div>
  ${seriesGraph(asset,m.folds.filter(s=>s.y>=m.first),modelGraph,true)}
  <details><summary>${t('연도별 학습 범위와 예측 오차','Training cutoffs and forecast errors')}</summary>
  ${tab([t('예측 시즌','Season'),t('마지막 학습 시즌','Train through'),t('실제','Actual'),label(modelGraph),t('실제 − 예측','Error')],m.folds.filter(x=>x.r[modelGraph]!=null).toReversed().map(x=>[yr(x.y),yr(x.through),ret(x.actual),ret(x.r[modelGraph]),pp(x.actual-x.r[modelGraph])]))}</details>
  </section>`+scores(m)+neural(m)+(f?`<section class="panel"><div class="between"><h3>${t('입력 특성 민감도','Feature sensitivity')}</h3>${sel('importance',regressors.map(k=>[k,label(k)]),importance,t('민감도 모델','Sensitivity model'))}</div>
  ${tab([t('특성','Feature'),t('시작 직전','Input'),t('1σ 증가 시 변화','+1σ change'),'SHAP',t('상승 확률 변화','Change in P(up)')],features.map((name,i)=>[name,pct(r.x[['m5','m20','vol'][i]],2,i!==2),pp(f.sensitivity[importance][i]),pp(f.shap[importance].values[i]),pp(100*f.psensitivity[m.prob][i])]))}
  <p class="copy">${t('확률 변화 기준','Probability model')} · ${label(m.prob)}. ${t('한 번에 한 특성만 과거 훈련 표준편차만큼 높인 뒤 예측의 변화를 계산했습니다. 다른 조건은 고정했습니다. SHAP 열은 모든 훈련 시즌을 기준으로 8개 입력 조합을 계산해 얻은 기여도입니다. 인과관계를 뜻하지 않습니다.','Each feature is increased by one training standard deviation while holding the rest fixed. The separate SHAP column uses all eight feature combinations over the training background. Neither measure implies causation.')}</p>
  <p class="notice">${t('기준값','Base')} ${pct(f.shap[importance].base)} + ${t('SHAP 기여도 합','sum of SHAP values')} ${pp(f.shap[importance].values.reduce((a,b)=>a+b,0))} = ${label(importance)} ${pct(f.r[importance])}</p><hr class="rule"><h4>${t('이번 시즌 예측 분해','This season’s forecast decomposition')}</h4>
  ${measures([['Ridge',pct(f.r.ridge)],[t('MLP가 예측한 잔차','MLP residual'),pp(f.r.resid-f.r.ridge)],['Ridge + MLP',pct(f.r.resid)]])}</section>`:
  `<p class="copy">${t('기준일 종가가 나오기 전입니다. 학습 기록은 가장 최근 완료 시즌을 예측할 당시의 값입니다.','Pending the base close. Diagnostics correspond to the latest completed historical fold.')}</p>`);
}
function quote(k){
  const symbol='BITSTAMP:BTCUSD';
  const dlg=$('about');
  dlg.innerHTML=`<div class="between"><h2>${names[k]}</h2>${btn('close','',t('닫기','Close'),'pill')}</div>
    <p class="hint">${t('아래 시세와 일간 등락은 산타랠리 실측 수익률과 기준이 다릅니다. 시세가 지연되거나 제공되지 않을 수 있습니다.','Quotes and daily moves use a different clock from the study. Data can be delayed or unavailable.')}</p>
    <div class="tradingview-widget-container" style="margin-top:20px"><div class="tradingview-widget-container__widget"></div>
    <div class="tradingview-widget-copyright"><a href="https://www.tradingview.com/" target="_blank" rel="noopener">TradingView</a></div></div>
    <p class="copy"><a href="${links[k]}" target="_blank" rel="noopener">${t('제공처에서 시세 확인','View market source')} ↗</a></p>`;
  const widget=document.createElement('script');
  widget.src='https://s3.tradingview.com/external-embedding/embed-widget-single-quote.js';
  widget.async=true;
  widget.textContent=JSON.stringify({symbol,width:'100%',isTransparent:false,colorTheme:'dark',locale:ko?'kr':'en'});
  dlg.querySelector('.tradingview-widget-container').appendChild(widget);
  dlg.showModal();
}
function about(){
  $('about').innerHTML=`<div class="between"><h2>${t('예측 기준과 출처','Methodology & sources')}</h2>${btn('close','',t('닫기','Close'),'pill')}</div>
  <div class="copy"><h3>${t('한 시즌은 표본 하나입니다','One observation per season')}</h3>
  <p>${t('직전 종가부터 1월 두 번째 거래일 종가까지의 가격 수익률입니다. 배당·세금·거래 비용은 제외합니다. 비트코인 달력 기준은 UTC 12월 27일부터 1월 2일까지입니다. 현재 실측값은 완료 시즌의 학습과 통계에서 제외합니다.','Price returns run from the prior close through the second January session. Dividends, taxes and costs are excluded. The alternative BTC series uses December 27–January 2 UTC. Incomplete returns never enter training or summary statistics.')}</p>
  <h3>${t('시작 전 전망과 관측치','Forecast and observation')}</h3>
  <p>${t('전망은 첫 거래일 직전의 종가까지로 산출한 전체 시즌 추정치입니다. 남은 기간은 이전 각 시즌의 같은 관측일부터 마지막 날까지의 평균입니다. 예상 범위는 사전 선택 모델의 과거 순차 예측 오차 10·90백분위수를 더한 값입니다. 미래 수익을 보장하지 않습니다. 비상승은 하락과 보합을 합친 값입니다.','Forecasts use data through the prior close and cover all seven sessions. Remaining-period averages run from the same point in historical seasons to their ends. Bands add the 10th and 90th percentiles of historical walk-forward errors. Coverage is not guaranteed. Non-gain includes flat outcomes.')}</p>
  <h3>${t('시간순 검증','Validation')}</h3><p>${t('과거 시즌만으로 다음 한 시즌을 예측합니다. 최초 12시즌(BTC 5시즌) 이후부터 순차 예측을 쌓고, Ridge 오차 5개가 생기면 잔차 MLP를 시작합니다. 최근 12시즌(BTC 4시즌)을 제외한 공통 검증 구간에서 과거 평균보다 MAE가 5% 이상 줄고 RMSE가 늘지 않는 모델을 찾습니다. 확률은 Brier 점수가 5% 이상 개선되어야 채택합니다. 검증이 10개 미만이면 기준 모델을 유지합니다.','Each fold predicts one unseen season. Start with 12 seasons (BTC 5), then accumulate five Ridge errors for the residual MLP. Reserve 12 final seasons (BTC 4). A challenger must reduce development MAE by at least 5% without increasing RMSE. Probability selection requires at least 5% lower Brier score. Fewer than ten development folds keeps the baselines.')}</p>
  <h3>${t('데이터 출처','Sources')}</h3><p><a target="_blank" rel="noopener" href="https://fred.stlouisfed.org/series/NASDAQCOM">Nasdaq / FRED</a> · <a target="_blank" rel="noopener" href="https://github.com/fja05680/dow-sp500-100-years">S&P 500 ${'1950–2016'}</a> · <a target="_blank" rel="noopener" href="https://fred.stlouisfed.org/series/SP500">S&P DJI / FRED</a> · <a target="_blank" rel="noopener" href="https://finance.yahoo.com/quote/%5ESPX/history/">Yahoo Finance</a> · <a target="_blank" rel="noopener" href="https://github.com/coinmetrics/data">Coin Metrics</a> · <a target="_blank" rel="noopener" href="https://github.com/rcaljouw/btc-price-history">Bitstamp</a> · <a target="_blank" rel="noopener" href="https://fred.stlouisfed.org/series/FEDFUNDS">FEDFUNDS</a></p>
  <p>${t('S&P 500은 1957년 출범 전 소급 자료를 포함합니다. 비트코인은 2010~2025년 Coin Metrics PriceUSD, 2026년부터 Bitstamp UTC 종가입니다. 거시지표는 사후 분석에만 사용합니다.','The S&P series includes pre-launch history before 1957. BTC uses Coin Metrics PriceUSD through 2025 and Bitstamp UTC closes from 2026. Macro data are descriptive only.')}</p>
  <p>${t('연구·학습 목적입니다. 투자 권유가 아니며 손실이 발생할 수 있습니다.','For research and education. Not investment advice. Losses are possible.')}</p></div>`;
  $('about').showModal();
}
function render(){
  hideTip();plots.length=0;
  header();
  $('main').innerHTML=page==='home'?home():page==='history'?history():lab();
  $('foot').innerHTML=`<div class="between"><b>Santa Rally AI · DrakeOfAi</b>${btn('about','',t('분석 방법 및 출처','Methodology & sources')+' ↗','textbtn')}</div>
    <p>${t('집계 시각','Snapshot built')} · ${new Date(D.built).toLocaleString(ko?'ko-KR':'en-US',{timeZone:'Asia/Seoul'})} KST · ${t('실시간 시세가 아닙니다. 연구·학습용이며 투자 손실이 발생할 수 있습니다.','Delayed data for research only. Not investment advice. Capital at risk.')}</p>
    <p>© Coin Metrics · <a href="https://creativecommons.org/licenses/by-nc/4.0/" target="_blank" rel="noopener">CC BY-NC 4.0</a> · ${t('비트코인 가격에서 시즌 수익률을 계산했습니다.','BTC price data transformed into season returns.')}</p>`;
  paint();
}
function setAsset(k){
  asset=k;years=[D.year-1];liveOnly=false;sort='date';picked='resid';subset='test';importance='ridge';modelGraph='resid';
}
function act(a,v){
  let jump=false,focus='';
  if(a==='quote'){quote(v);return}
  if(a==='about'){about();return}
  if(a==='close'){$('about').close();return}
  if(a==='lang'){ko=v==='ko';try{localStorage.setItem('santa-lang',v)}catch{}}
  if(a==='snow'){snow=!snow;try{localStorage.setItem('santa-snow',snow?'on':'off')}catch{}header();return}
  if(a==='page'){page=v;jump=true}
  if(a==='explore'||a==='model'){setAsset(v);page=a==='model'?'lab':'history';jump=true}
  if(a==='asset')setAsset(v);
  if(a.startsWith('plot-'))graphMode[a.slice(5)]=v;
  if(a.startsWith('span-'))range[a.slice(5)]=v;
  if(a==='year')years=[+v,...years.slice(1).filter(y=>y!==+v)];
  if(a==='add'&&v)years=[...years.slice(0,3),+v];
  if(a==='remove'&&years.length>1)years=years.filter(y=>y!==+v);
  if(a==='sort')sort=v;
  if(a==='cross')cross=+v;
  if(a==='subset')subset=v;
  if(a==='cal')picked=v;
  if(a==='importance')importance=v;
  if(a==='modelGraph')modelGraph=v;
  if(a==='after'){liveOnly=!liveOnly;years=years.filter(y=>y>=1957);if(!years.length)years=[D.year-1]}
  if(a==='bar'){
    if(page==='home'){setAsset(v[0]);page='history';years=[v[1]]}
    else years=[v[1],...years.filter(y=>y!==v[1])].slice(0,4);
    focus='detail';
  }
  const top=scrollY;
  render();
  if(focus)$(focus).scrollIntoView({block:'start'});
  else scrollTo(0,jump?0:top);
}
document.addEventListener('change',e=>{if(e.target.dataset.change)act(e.target.dataset.change,e.target.value)});
document.addEventListener('click',e=>{
  const button=e.target.closest('[data-do]'),hit=e.target.closest('.hit');
  if(button){act(button.dataset.do,button.dataset.v);return}
  if(hit){
    const plot=plots[hit.closest('[data-chart]').dataset.chart];
    if(plot.action)act('bar',[plot.asset,plot.action[+hit.dataset.index]]);
    else showTip(e);
  }
});
document.addEventListener('keydown',e=>{if(e.target.closest?.('.hit')&&['Enter',' '].includes(e.key)){e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}))}});
document.querySelector('.snow').innerHTML=Array.from({length:49},(_,i)=>{
  let size=i%3+1;
  return `<i style="left:${(i*97.3)%100}%;width:${size}px;height:${size}px;animation-duration:${11+i%12}s;animation-delay:-${(i*5.7)%20}s;opacity:${.17+i%4*.1}"></i>`
}).join('');
render();
