# © 2026 David Sichynava Все права защищены.
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = 'file://' + os.path.join(ROOT, 'build', '4meter.html')
import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=__import__('os').environ.get('CHROME_PATH', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width':1600,'height':950})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(APP)
        await pg.click('#bDemo'); await pg.wait_for_timeout(500)
        await pg.evaluate("""()=>{const v=S.model.over[0];let best=null;for(const w of S.model.walls){const n=v.pts.length;for(let i=0;i<n;i++){const a=v.pts[i],b=v.pts[(i+1)%n];if(C.segProj(a,w.a,w.b).d<60&&C.segProj(b,w.a,w.b).d<60&&C.dist(a,b)<1000)best=w;}}
          const win=S.model.openings.find(o=>o.kind==='window'&&o.wall===best?.id)||S.model.openings.find(o=>o.kind==='window');win.hinge='s1';S.elev=best.id;setTab('elev')}""")
        await pg.wait_for_timeout(300); await pg.screenshot(path='c5.png')
        await pg.evaluate("()=>{setTab('v3')}"); await pg.wait_for_timeout(300); await pg.screenshot(path='c6.png')
        print(errs); await b.close()
asyncio.run(main())
