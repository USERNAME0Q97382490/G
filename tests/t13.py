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
        await pg.evaluate("()=>{S.view.k*=1.35;render()}"); await pg.wait_for_timeout(200)
        await pg.screenshot(path=__import__('os').path.join(__import__('tempfile').gettempdir(),'4meter-tests-e1.png'), clip={'x':300,'y':150,'width':1000,'height':770})
        await pg.evaluate("()=>{setTab('v3');document.querySelector('[data-view=iso]').click()}"); await pg.wait_for_timeout(300)
        await pg.screenshot(path=__import__('os').path.join(__import__('tempfile').gettempdir(),'4meter-tests-e2.png'), clip={'x':300,'y':150,'width':1000,'height':770})
        print('errors',errs); await b.close()
asyncio.run(main())
