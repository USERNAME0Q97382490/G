# © 2026 David Sichynava Все права защищены.
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = 'file://' + os.path.join(ROOT, 'build', '4meter.html')
import asyncio, subprocess, os, tempfile, time
from playwright.async_api import async_playwright
B=os.path.join(ROOT,'build')
data=tempfile.mkdtemp(); env={**os.environ,'DATA_DIR':data,'PORT':'18555','NODE_NO_WARNINGS':'1','ADMIN_PASSWORD':'Adm1n-Strong-Pass-42','USER_PASSWORD':'Us3r-Strong-Pass-42'}
print(subprocess.run(['node',B+'/server/cli.mjs','init'],env=env,capture_output=True,text=True).stdout.strip().splitlines()[0])
srv=subprocess.Popen(['node',B+'/server/server.mjs'],env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT); time.sleep(1.2)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=__import__('os').environ.get('CHROME_PATH', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width':1500,'height':900}, accept_downloads=True)
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console:'+m.text) if m.type=='error' else None)
        await pg.goto('http://localhost:18555/'); await pg.wait_for_timeout(1500)
        print('url', pg.url); await pg.screenshot(path=__import__('os').path.join(__import__('tempfile').gettempdir(),'4meter-tests-h1.png'))
        await pg.fill('#login','User'); await pg.fill('#password','wrong-wrong'); await pg.click('#btn'); await pg.wait_for_selector('#btn:not([disabled])')
        print('msg', await pg.inner_text('#msg'))
        await pg.fill('#password','Us3r-Strong-Pass-42'); await pg.click('#btn'); await pg.wait_for_url('http://localhost:18555/'); await pg.wait_for_timeout(1200)
        print('who', (await pg.inner_text('#who')).replace('\n',' | '))
        await pg.click('#bDemo'); await pg.wait_for_timeout(500)
        await pg.click('#srvSave'); await pg.wait_for_timeout(800); print('save', await pg.inner_text('#status'))
        await pg.click('#srvOpen'); await pg.wait_for_timeout(500); print('list', (await pg.inner_text('#dlg')).replace('\n',' | ')[:160])
        await pg.click('[data-open]'); await pg.wait_for_timeout(800); print('open', await pg.inner_text('#status'))
        await pg.screenshot(path=__import__('os').path.join(__import__('tempfile').gettempdir(),'4meter-tests-h2.png'))
        async with pg.expect_download(timeout=120000) as d: await pg.click('#bPdf')
        print('pdf on server ok', (await d.value).suggested_filename)
        await pg.click('#srvOut'); await pg.wait_for_timeout(800); print('after logout', pg.url)
        r = await pg.goto('http://localhost:18555/js/core.js'); print('core after logout', r.status)
        print('errors', errs); await b.close()
try: asyncio.run(main())
finally:
    srv.terminate(); print(srv.stdout.read().decode()[-600:])
