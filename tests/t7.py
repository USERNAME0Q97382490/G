# © 2026 David Sichynava Все права защищены.
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = 'file://' + os.path.join(ROOT, 'build', '4meter.html')
import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=__import__('os').environ.get('CHROME_PATH', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width':1500,'height':900})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(APP)
        await pg.click('#bDemo'); await pg.wait_for_timeout(400)
        # change a comm type, set room thickness, add manual window
        r=await pg.evaluate("""()=>{const c=S.model.comms[0];S.sel={type:'comm',id:c.id};inspector();document.getElementById('iType').value='Интернет RJ45';document.getElementById('iApply').click();
          const l=S.model.loops[1];S.sel={type:'loop',id:l.id};document.getElementById('wT').value='300';document.getElementById('wKeepAuto').checked=false;document.getElementById('bTRoom').click();
          const w=S.model.walls.find(w=>w.loop===l.id&&!S.model.openings.some(o=>o.wall===w.id));addOpening(w,C.wallLen(w)/2,'window');
          return [c.id,l.name,S.model.walls.filter(w=>w.loop===l.id).map(w=>w.t).join(','),S.model.openings.length]}""")
        print(r)
        await pg.evaluate("()=>document.getElementById('bRebuild').click()"); await pg.wait_for_timeout(300)
        r2=await pg.evaluate("()=>[S.model.comms[0].type,S.model.walls.filter(w=>w.loop===S.model.loops[1].id).map(w=>w.t).join(','),S.model.openings.length,S.model.openings.filter(o=>!o.auto).length]")
        print('after rebuild',r2)
        async with pg.expect_download() as d: await pg.click('#bSave')
        dl=await d.value; await dl.save_as('proj.json')
        await pg.reload(); await pg.set_input_files('#fProj','proj.json'); await pg.wait_for_timeout(400)
        r3=await pg.evaluate("()=>[S.files.length,S.model.walls.length,S.model.comms[0].type,S.model.openings.length]")
        print('reloaded',r3)
        await pg.click('#bUndo'); await pg.click('[data-tab=v3]'); await pg.wait_for_timeout(200)
        await pg.mouse.click(750,500); await pg.wait_for_timeout(200)
        print(await pg.inner_text('#insp'))
        print('errors',errs)
        await b.close()
asyncio.run(main())
