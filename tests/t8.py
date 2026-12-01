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
        await pg.goto(APP)
        await pg.click('#bDemo'); await pg.wait_for_timeout(400)
        f="()=>S.model.loops.map(l=>l.name+':'+l.walls.map(id=>S.model.walls.find(w=>w.id===id).t).join(',')).join(' | ')"
        print(await pg.evaluate(f))
        await pg.evaluate("()=>{const l=S.model.loops[1];S.sel={type:'loop',id:l.id};document.getElementById('wT').value='300';document.getElementById('wKeepAuto').checked=false;document.getElementById('bTRoom').click();}")
        print(await pg.evaluate(f))
        await pg.evaluate("()=>document.getElementById('bRebuild').click()"); await pg.wait_for_timeout(300)
        print(await pg.evaluate(f))
        await b.close()
asyncio.run(main())
