"""Run on GitHub's Linux runner against the public build served over HTTP."""
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright

if __name__=='__main__':
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory='site'))
    Thread(target=server.serve_forever,daemon=True).start()
    Path('screens').mkdir(exist_ok=True)
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        for width,height in [(1440,1000),(390,844),(320,680)]:
            p=browser.new_page(viewport={'width':width,'height':height})
            problems=[]
            p.on('pageerror',lambda e:problems.append(str(e)))
            p.goto(f'http://127.0.0.1:{server.server_port}/',wait_until='load')
            assert p.locator('article.asset').count()==3
            assert p.locator('html').get_attribute('lang')=='ko'
            assert p.locator('.author img').evaluate('e=>e.naturalWidth>0')
            assert p.locator('a.author').get_attribute('href')=='https://github.com/DrakeOfAi'
            def check(name):
                assert not problems,problems
                assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(name,width)
                p.screenshot(path=f'screens/{name}-{width}.png')
            check('home')
            p.locator('button[data-v="en"]').click()
            p.reload(wait_until='load')
            assert p.locator('html').get_attribute('lang')=='en'
            p.locator('#plot0 .hit').nth(29).hover()
            assert '2000' in p.locator('#tip').inner_text()
            p.locator('#plot0 .hit').nth(29).click()
            p.locator('[data-change="add"]').select_option('2020')
            assert p.locator('#detail [data-do="remove"]').count()==2
            p.locator('[data-change="sort"]').select_option('top')
            check('history')
            p.locator('[data-do="asset"][data-v="btc"]').click()
            p.locator('[data-do="asset"][data-v="utc"]').click()
            assert 'UTC' in p.locator('main').inner_text()
            p.locator('[data-change="cross"]').select_option('1950')
            p.locator('nav [data-v="lab"]').click()
            p.locator('[data-v="dev"]').click()
            p.locator('[data-change="cal"]').select_option('logit')
            check('lab')
            p.locator('[data-v="ko"]').click()
            p.locator('nav [data-v="home"]').click()
            p.locator('[data-do="plot-nas"][data-v="pred"]').click()
            p.locator('main [data-do="about"]').click()
            assert p.locator('dialog').is_visible()
            assert not problems,problems
            p.close()
        browser.close()
    server.shutdown()
