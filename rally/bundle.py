"""Pack a portable, dependency-free single HTML document for local use."""
from base64 import b64encode
from pathlib import Path
import json


def pack(private=True):
    def content(name):
        return Path('site',name).read_text()
    html=content('index.html')
    dataset=Path('private/data.js' if private else 'site/data.js').read_text()
    doc=json.loads(dataset.split('=',1)[1].strip(' ;\n'))
    assert doc['private']==private
    extras=Path('.cache/ohlcv.json')
    if private and extras.exists():
        ohlcv=json.loads(extras.read_text())
        for key,asset in doc['assets'].items():
            prices=ohlcv.get('btc' if key=='utc' else key,{})
            for r in asset['rows']:
                r['bars']=[prices.get(d) for d in r['days'][:len(r['path'])]]
        dataset='window.RALLY='+json.dumps(doc,separators=(',',':'),allow_nan=False)+';'
    html=html.replace('<link rel="icon" href="assets/hand.png">','')
    html=html.replace('<link rel="stylesheet" href="style.css">','<style>'+content('style.css')+'</style>')
    html=html.replace('<script src="data.js" defer></script>','').replace('<script src="app.js" defer></script>','')
    html=html.replace('</body>','<script>'+dataset+'</script>\n<script>'+content('app.js')+'</script></body>')
    for name,mime in [('winter.jpg','jpeg'),('hand.png','png')]:
        data=b64encode(Path('site/assets',name).read_bytes()).decode('ascii')
        html=html.replace('assets/'+name,'data:image/'+mime+';base64,'+data)
    out=Path('outputs')
    out.mkdir(exist_ok=True)
    target=out/('Santa-Rally-AI.html' if private else 'Santa-Rally-AI-public.html')
    target.write_text(html)
    print(target,target.stat().st_size)


if __name__=='__main__':
    pack()
