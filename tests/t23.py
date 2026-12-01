# © 2026 David Sichynava Все права защищены.
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = 'file://' + os.path.join(ROOT, 'build', '4meter.html')
import asyncio
from playwright.async_api import async_playwright
JS = r"""()=>{
 const M=S.model, o={};
 o.marks=(M.marks||[]).length; o.commsAtMarkLevel=M.comms.filter(c=>c.zRaw!=null&&c.surface!=='wall'&&!c.linear&&(c.zRaw<=70)).length;
 o.edge=M.over.filter(v=>/Кромка/.test(v.note||v.name||'')).length;
 o.bigBeams=M.over.filter(v=>v.kind==='beam'&&C.polyArea&&C.polyArea(v.pts)/1e6>0.3*Math.max(1,M.loops[0].area)).length;
 o.areas=M.loops.map(l=>[l.closed,+(l.area||0).toFixed(2)]);
 o.zeroArea=M.loops.filter(l=>!(l.area>0)).length;
 return o}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=__import__('os').environ.get('CHROME_PATH', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width':1600,'height':950})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(APP); await pg.click('#bDemo'); await pg.wait_for_timeout(600)
        r = await pg.evaluate(JS); print(r)
        assert r['edge']==0 and r['zeroArea']==0 and r['bigBeams']==0, r
        await pg.screenshot(path='t23.png')
        print('errors',errs); assert not errs; await b.close()
asyncio.run(main())
