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
        await pg.set_input_files('#fDxf',os.path.join(ROOT,'tests','fixtures','niche.dxf')); await pg.wait_for_timeout(600)
        # проверка наложений: все подписи, размещённые через placer
        r=await pg.evaluate("""()=>{const orig=placer;let boxes=[],fails=0;window.placer=()=>{const pl=orig();return{take(x,y,w,h,t){const r=pl.take(x,y,w,h,t);if(r)boxes.push([x+r[0],y+r[1],w,h]);else fails++;return r},add(x,y,w,h){boxes.push([x,y,w,h]);pl.add(x,y,w,h)}}};
          draw();let ov=0;for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){const a=boxes[i],b=boxes[j];if(Math.abs(a[0]-b[0])<(a[2]+b[2])/2-1&&Math.abs(a[1]-b[1])<(a[3]+b[3])/2-1)ov++}
          window.placer=orig;return {boxes:boxes.length,fails,overlaps:ov}}""")
        print(r)
        await pg.screenshot(path=__import__('os').path.join(__import__('tempfile').gettempdir(),'4meter-tests-g1.png'), clip={'x':300,'y':130,'width':1000,'height':800})
        print('errors',errs); await b.close()
asyncio.run(main())
