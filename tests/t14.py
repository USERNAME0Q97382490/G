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
        await pg.click('#bDemo'); await pg.wait_for_timeout(400)
        await pg.evaluate("()=>{const c=S.model.comms.find(c=>c.auto&&c.surface==='wall');S.sel={type:'comm',id:c.id};inspector()}")
        await pg.click('#iNewType'); await pg.fill('#ntName','Вывод под бойлер'); await pg.fill('#ntCode','ВБ'); await pg.click('#ntOk'); await pg.wait_for_timeout(200)
        print(await pg.evaluate("()=>[S.model.comms.find(c=>c.id===S.sel.id).type, CODES['Вывод под бойлер'], S.types.length, [...document.querySelectorAll('#mType option')].some(o=>o.value==='Вывод под бойлер')]"))
        await pg.screenshot(path=__import__('os').path.join(__import__('tempfile').gettempdir(),'4meter-tests-f1.png'), clip={'x':1300,'y':50,'width':300,'height':500})
        await pg.evaluate("()=>{$('cSeams').checked=true;$('cSeams').onchange()}"); await pg.wait_for_timeout(400)
        print(await pg.evaluate("()=>S.model.comms.filter(c=>c.type==='Шов').map(c=>c.surface+' '+c.len)"))
        print(await pg.evaluate("()=>S.model.comms.find(c=>c.type==='Вывод под бойлер')?.type"))
        print('errors',errs); await b.close()
asyncio.run(main())
