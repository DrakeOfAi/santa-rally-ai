import csv
import io
import json
from pathlib import Path
import unittest
import numpy as np
from rally import events, models, collect


class Release(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.doc=json.loads(Path('site/data.js').read_text().split('=',1)[1].strip(' ;\n'))
        cls.assets=cls.doc['assets']

    def test_splits_and_targets(self):
        self.assertFalse(self.doc['private'])
        for k,a in self.assets.items():
            rows=a['rows']
            self.assertEqual([r['y'] for r in rows],list(range(events.START[k],self.doc['year']+1)))
            done=[r for r in rows if r['ret'] is not None]
            self.assertEqual(a['stats']['n'],len(done))
            for r in rows:
                self.assertEqual(len(set(r['days'])),8)
                self.assertEqual(r['days'],sorted(r['days']))
                self.assertEqual(sum(d[5:7]=='12' for d in r['days']),6)
                if k in ('nas','sp') or r['y']>=2026:
                    self.assertNotIn('px',r)
                if r['ret'] is not None:
                    self.assertEqual(len(r['path']),8)
                    self.assertAlmostEqual(r['path'][-1],r['ret'],delta=.00051)
            m=a['model']
            seen=set()
            for fold in m['folds']:
                self.assertLess(fold['through'],fold['y'])
                self.assertNotIn(fold['y'],seen)
                self.assertTrue(all(0<=v<=1 for v in fold['p'].values()))
                seen.add(fold['y'])
            self.assertTrue(all(f['y']<m['cut'] for f in m['folds'][:-m['hold']]))
            scores=models.score(m['folds'][-m['hold']:])
            for name,stats in scores.items():
                for metric in ('mae','rmse','brier'):
                    if metric in stats:
                        self.assertAlmostEqual(m['test'][name][metric],stats[metric],places=5)
            if m['forecast']:
                for model,v in m['forecast']['shap'].items():
                    self.assertAlmostEqual(v['base']+sum(v['values']),m['forecast']['r'][model],places=4)

    def test_independent_price_controls(self):
        rows=self.assets['sp']['rows']
        recent=next(r for r in rows if r['y']==2025)
        self.assertEqual(recent['days'][0],'2025-12-23')
        self.assertEqual(recent['days'][-1],'2026-01-05')
        self.assertEqual(events.calendar(2026),['2026-12-23','2026-12-24','2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-04','2027-01-05'])
        for k,base,d1 in [('nas',25028.96,25187.15),('sp',7378.44,7430.93),('btc',47013.31,49186.63)]:
            r=next(s for s in self.assets[k]['rows'] if s['y']==2026)
            self.assertAlmostEqual(r['path'][1],events.change(base,d1),delta=.00051)
        self.assertEqual(self.assets['utc']['rows'][0]['days'][0],'2010-12-26')

    def test_future_targets_do_not_change_earlier_folds(self):
        # Real BTC features from a private snapshot or a deterministic unit fixture in CI.
        if Path('.cache/market.json').is_file() and self.doc['year']==2026:
            rows=events.seasons(events.read(Path('.cache/market.json')),'btc',2026)[:16]
        else:
            rows=[dict(y=r['y'],ret=r['ret'],x=dict(m5=i,m20=i%3,vol=1+i%5))
                  for i,r in enumerate(self.assets['btc']['rows'][:16])]
        original=models.evaluate(rows,True)
        rows[-1]['ret']+=500
        changed=models.evaluate(rows,True)
        self.assertEqual(original['reg'],changed['reg'])
        self.assertEqual(original['prob'],changed['prob'])
        for a,b in zip(original['folds'],changed['folds']):
            self.assertEqual(a['r'],b['r'])
            self.assertEqual(a['p'],b['p'])

    def test_reject_conflicts_and_incomplete_windows(self):
        self.assertRaises(ValueError,events.unique,[('2024-12-31',1),('2024-12-31',2)])
        self.assertRaises(ValueError,events.features,{},2026,'2026-12-23',False)
        self.assertRaises(ValueError,events.dates,{'sp':{}},1999,'sp',False)
        rows=csv.reader(io.StringIO('date,Close\n2025-12-31,12\n2025-05-10,8\n2025-01-09,.\n'))
        self.assertEqual(dict(collect.streamed(rows,'Close','2024-01-01','2026-12-31')),{'2025-12-31':12.0})

    @unittest.skipUnless(Path('.cache/market.json').is_file(),'raw price feed required')
    def test_first_observation_has_no_effect_on_inputs(self):
        data=events.read(Path('.cache/market.json'))
        for k in ('nas','sp','btc'):
            r=events.seasons(data,k,self.doc['year'])[-1]
            if len(r['path'])<2:
                continue
            data[k][r['days'][1]]*=2
            modified=events.seasons(data,k,self.doc['year'])[-1]
            self.assertEqual(r['x'],modified['x'])
            self.assertNotEqual(r['path'],modified['path'])


if __name__=='__main__':
    unittest.main()
