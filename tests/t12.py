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
        await pg.set_input_files('#fPhotos',[os.path.join(ROOT,'tests','fixtures','ph%d.jpg'%i) for i in (1,2,3)]); await pg.wait_for_timeout(300)
        await pg.click('#pStrip img'); await pg.wait_for_timeout(150)   # окно фото открывается кликом по миниатюре
        await pg.click('#pNext'); await pg.wait_for_timeout(100)
        print(await pg.inner_text('#pName'))
        await pg.click('#pClose'); await pg.wait_for_timeout(100)
        await pg.set_input_files('#fLogo',os.path.join(ROOT,'tests','fixtures','logo.png')); await pg.wait_for_timeout(200)
        await pg.evaluate("()=>{$('sName').value='Обмерочный план кв. 12';$('sCli').value='Иванов';$('sTri').checked=true}")
        await pg.screenshot(path='d1.png')
        await pg.click('[data-tab=v3]'); await pg.wait_for_timeout(200)
        for v in ['top','side1','side2']:
            await pg.click(f'[data-view={v}]'); await pg.wait_for_timeout(250); await pg.screenshot(path=f'd_{v}.png')
        await pg.click('[data-tab=plan]')
        async with pg.expect_download() as d: await pg.click('#bDxf3')
        dl=await d.value; await dl.save_as('tri3d.dxf')
        async with pg.expect_download() as d: await pg.click('#bZip')
        dl=await d.value; await dl.save_as('sheets2.zip')
        print(await pg.inner_text('#status'))
        print('errors',errs); await b.close()
asyncio.run(main())
