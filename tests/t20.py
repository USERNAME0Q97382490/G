# © 2026 David Sichynava Все права защищены.
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = 'file://' + os.path.join(ROOT, 'build', '4meter.html')
import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=__import__('os').environ.get('CHROME_PATH', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width':1600,'height':1000})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(APP)
        await pg.click('#bDemo'); await pg.wait_for_timeout(500)
        # multi-select three walls of one room via multiToggle
        print(await pg.evaluate("""()=>{const M=S.model,l=M.loops.find(x=>x.kind==='room');
          S.sel={type:'wall',id:l.walls[0]}; multiToggle(l.walls[1]); multiToggle(l.walls[2]);
          return [S.multi.size, $('insp').querySelector('h2').textContent, !!$('iMh')]}"""))
        await pg.evaluate("()=>{$('iMh').value=2200; $('iMhApply').click()}"); await pg.wait_for_timeout(200)
        print(await pg.evaluate("""()=>{const ws=[...S.multi].map(W); return [ws.map(w=>w.h), S.model.loops[0].h,
          C.solids(S.model).filter(f=>f.tag===ws[0].id).reduce((m,f)=>Math.max(m,...f.p.map(p=>p[2])),0)]}"""))
        await pg.evaluate("()=>{setTab('v3')}"); await pg.wait_for_timeout(400); await pg.screenshot(path='r_h3d.png')
        print(await pg.evaluate("()=>{rebuild(true); return [...S.model.walls.filter(w=>w.h)].length}"))
        # linear comm by points
        print(await pg.evaluate("""()=>{setTab('plan'); setTool('cline'); $('mType').value='Светодиодная лента'; $('mWid').value=40;
          clClick([1000,1000]); clClick([5000,1000]); clClick([5000,3000]); clFinish();
          const c=S.model.comms.find(x=>x.shape==='нанесено вручную'); return [c.type,c.len,c.wid,c.path.length,C.commQuads(c).length]}"""))
        await pg.evaluate("()=>{setTool('select'); fit()}"); await pg.wait_for_timeout(300); await pg.screenshot(path='r_cline.png')
        print('errors',errs); await b.close()
asyncio.run(main())
