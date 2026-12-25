// Browser-independent render and state tests. Run with Node >=20.
import {readFileSync} from 'node:fs';
const source=readFileSync('site/app.js','utf8');
const data=readFileSync('site/data.js','utf8');
function smoke(width,source,data){
  const ui={},prefs={},ensure=(ok,msg)=>{if(!ok)throw Error(width+' '+msg)};
  const node=(id)=>ui[id]??={clientWidth:width,clientHeight:193,innerHTML:'',classList:{toggle(){}},showModal(){},close(){},scrollIntoView(){}};
  const doc={documentElement:{},getElementById:node,addEventListener(){},querySelector:node};
  const storage={getItem:k=>prefs[k],setItem:(k,v)=>prefs[k]=v};
  const api=new Function('document','window','localStorage','matchMedia','addEventListener','scrollTo','scrollY',data+'\n'+source+'\nreturn {act,plots,render,about};');
  const window={};
  const {act,plots,about}=api(doc,window,storage,()=>({matches:false}),()=>{},()=>{},0);
  function check(){
    ensure(ui.main.innerHTML.length>800,'screen blank');
    ensure(plots.length>0,'plots missing');
    for(let i=0;i<plots.length;i++)ensure(!/NaN|Infinity|undefined/.test(ui['plot'+i].innerHTML),'invalid SVG');
    ensure(!/NaN|Infinity|undefined/.test(ui.main.innerHTML),'invalid text');
    if(prefs['santa-lang']==='en')ensure(!/[가-힣]/.test(ui.main.innerHTML+ui.intro.innerHTML+ui.foot.innerHTML+ui.nav.innerHTML),'untranslated text');
  }
  ensure(doc.documentElement.lang==='ko','must default to ko');
  for(const lang of ['ko','en']){
    act('lang',lang);ensure(prefs['santa-lang']===lang,'preference not saved');
    act('page','home');check();about();
    for(const k of ['nas','sp','btc']){
      for(const mode of ['pred','bars']){act('plot-'+k,mode);act('span-'+k,'10');check()}
    }
    act('bar',['nas',2000]);ensure(ui.main.innerHTML.includes('11.82%'),'wrong year');
    for(const k of ['nas','sp','btc','utc']){
      act('page','history');act('asset',k);check();
      if(k==='sp'){act('after','');check()}
      act('year','2026');act('add','2024');act('sort','top');act('cross','1950');check();
      act('model',k);check();
      for(const part of ['all','dev','test']){act('subset',part);act('cal','logit');act('modelGraph','forest');check()}
    }
  }
}
for(const w of [290,365,640,1040])smoke(w,source,data);
console.log('Render, language, navigation and SVG unit checks passed.');
