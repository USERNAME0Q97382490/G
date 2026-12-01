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
        await pg.set_input_files('#fDxf',os.path.join(ROOT,'tests','fixtures','big.dxf')); await pg.wait_for_timeout(800)
        print(await pg.inner_text('#status'))
        await pg.screenshot(path='b1.png')
        t=await pg.evaluate("()=>{const t=performance.now();for(let i=0;i<10;i++)draw();return (performance.now()-t)/10}")
        print('draw ms',t)
        # zoom on a room and click a wall, open elevation
        await pg.mouse.move(700,500)
        for i in range(4): await pg.mouse.wheel(0,-300); await pg.wait_for_timeout(50)
        await pg.screenshot(path='b2.png')
        # demo elevation
        await pg.click('#bDemo'); await pg.wait_for_timeout(500)
        await pg.evaluate("()=>{const w=S.model.walls.find(w=>S.model.comms.filter(c=>c.wall===w.id).length>=2)||S.model.walls[0];S.sel={type:'wall',id:w.id};S.elev=w.id;inspector();setTab('elev')}")
        await pg.wait_for_timeout(300); await pg.screenshot(path='b3.png')
        # add door via tool click on a wall in plan
        await pg.evaluate("()=>{setTab('plan');fit()}"); await pg.wait_for_timeout(300)
        await pg.click('[data-tool=door]')
        pt=await pg.evaluate("()=>{const w=S.model.walls.find(w=>C.wallLen(w)>4000&&!S.model.openings.some(o=>o.wall===w.id));const p=screenT()(C.wallAt(w,C.wallLen(w)*0.3));const r=cv.getBoundingClientRect();return [p[0]+r.left,p[1]+r.top]}")
        await pg.mouse.click(pt[0],pt[1]); await pg.wait_for_timeout(200)
        print(await pg.inner_text('#status'))
        await pg.click('[data-tool=select]')
        await pg.screenshot(path='b4.png')
        print('errors',errs)
        await b.close()
asyncio.run(main())
