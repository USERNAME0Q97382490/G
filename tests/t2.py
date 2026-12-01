# © 2026 David Sichynava Все права защищены.
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = 'file://' + os.path.join(ROOT, 'build', '4meter.html')
import asyncio, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=__import__('os').environ.get('CHROME_PATH', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width':1600,'height':950})
        errs=[]
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append('console:'+m.text) if m.type=='error' else None)
        await pg.goto(APP)
        await pg.click('#bDemo'); await pg.wait_for_timeout(600)
        await pg.screenshot(path='s1.png')
        print(await pg.inner_text('#rep'))
        print(await pg.inner_text('#status'))
        # thickness all
        await pg.fill('#wT','250'); await pg.click('#bTAll'); await pg.wait_for_timeout(200)
        print('T:',await pg.inner_text('#status'))
        await pg.click('[data-tab=v3]'); await pg.wait_for_timeout(400); await pg.screenshot(path='s2.png')
        await pg.click('[data-tab=plan]'); await pg.wait_for_timeout(300)
        async with pg.expect_download() as d: await pg.click('#bDxf')
        dl=await d.value; await dl.save_as('out2d.dxf')
        async with pg.expect_download() as d: await pg.click('#bDxf3')
        dl=await d.value; await dl.save_as('out3d.dxf')
        async with pg.expect_download() as d: await pg.click('#bZip')
        dl=await d.value; await dl.save_as('sheets.zip')
        async with pg.expect_download() as d: await pg.click('#bSave')
        dl=await d.value; await dl.save_as('proj.json')
        print('errors', errs)
        await b.close()
asyncio.run(main())
