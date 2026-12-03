# © 2026 David Sichynava Все права защищены.
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = 'file://' + os.path.join(ROOT, 'build', '4meter.html')
import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=__import__('os').environ.get('CHROME_PATH', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width':1600,'height':950}, accept_downloads=True)
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(APP)
        await pg.click('#bDemo'); await pg.wait_for_timeout(500)
        await pg.evaluate("()=>{$('sObj').value='Учебный объект'}")
        import time; t=time.time()
        async with pg.expect_download(timeout=120000) as d: await pg.click('#bPdf')
        dl=await d.value; await dl.save_as(__import__('os').path.join(__import__('tempfile').gettempdir(),'4meter-tests-pdf.zip'))
        print('pdf s', round(time.time()-t,1), await pg.inner_text('#status'))
        print('errors',errs); await b.close()
asyncio.run(main())
