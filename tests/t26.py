# © 2026 David Sichynava Все права защищены.
# метки на плане: выбор, перевод в коммуникацию, удаление переживает перестроение
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = 'file://' + os.path.join(ROOT, 'build', '4meter.html')
import asyncio
from playwright.async_api import async_playwright
JS = r"""()=>{
 const M=S.model,o={};
 o.marks=M.marks.length; o.comms=M.comms.length;
 o.noPointComms=!M.comms.some(c=>c.shape==='точка');
 // выбор метки кликом по её координатам
 const k=M.marks[0]; S.view.cx=k.p[0]; S.view.cy=k.p[1]; S.view.k=0.25; render();
 const T=screenT(), s=T(k.p); o.pick=JSON.stringify(pick(s[0],s[1]));
 S.sel={type:'mark',id:k.id}; inspector(); o.hasBtn=!!$('iMkComm');
 $('iMkComm').click();
 o.afterConv=[S.model.marks.length, S.model.comms.length, S.sel.type];
 const c=S.model.comms.find(x=>x.shape==='из метки'); o.conv=[c.surface,c.type];
 // удаление второй метки и перестроение
 const k2=S.model.marks[0]; S.sel={type:'mark',id:k2.id}; delSel();
 o.afterDel=S.model.marks.length;
 rebuild(true,true);
 o.afterRebuild=[S.model.marks.length, S.model.comms.filter(x=>x.shape==='из метки').length];
 return o}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=__import__('os').environ.get('CHROME_PATH', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1600, 'height': 950})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(APP); await pg.click('#bDemo'); await pg.wait_for_timeout(600)
        r = await pg.evaluate(JS); print(r)
        assert r['noPointComms'], r
        assert r['marks'] >= 2 and r['comms'] >= 10, r
        assert '"mark"' in r['pick'], r
        assert r['hasBtn'] and r['afterConv'][0] == r['marks'] - 1 and r['afterConv'][2] == 'comm', r
        assert r['afterDel'] == r['marks'] - 2, r
        assert r['afterRebuild'] == [r['marks'] - 2, 1], r      # удалённая метка не вернулась, коммуникация из метки осталась
        print('errors', errs); assert not errs
        await b.close()
asyncio.run(main())
