# © 2026 David Sichynava Все права защищены.
# виды проёмов (раздвижная, арка), общая подпись на плане и развёртке,
# сброс каждой папки в «Путях» по отдельности
import os, asyncio
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = 'file://' + os.path.join(ROOT, 'build', '4meter.html')
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=__import__('os').environ.get('CHROME_PATH', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1500, 'height': 900})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(APP); await pg.click('#bDemo'); await pg.wait_for_timeout(800)

        # 1) в свойствах проёма есть список видов, он меняется вместе с типом
        r = await pg.evaluate("""()=>{const o=S.model.openings.find(x=>x.kind==='door'); S.sel={type:'open',id:o.id}; inspector();
            const s=document.getElementById('iSub'); return {n:s.options.length, first:s.options[0].text};}""")
        assert r['n'] >= 10 and 'одностворчатая' in r['first'], r
        wnd = await pg.evaluate("""()=>{const s=document.getElementById('iK'); s.value='window'; s.onchange({target:s});
            return [...document.getElementById('iSub').options].map(o=>o.text);}""")
        assert 'Панорамное' in wnd and 'Арочное' in wnd, wnd

        # 2) раздвижная и арка узнаются, подпись одна и та же на плане и в развёртке
        lab = await pg.evaluate("""()=>{const o=S.model.openings.find(x=>x.kind==='door');
            o.sub='Раздвижная (слайдинг)'; const a={sliding:isSliding(o), leafless:isLeafless(o), lab:openLabel(o,true)};
            o.sub='Без полотна (арка)'; const b={sliding:isSliding(o), leafless:isLeafless(o)};
            o.sub=undefined; return {a,b};}""")
        assert lab['a']['sliding'] and not lab['a']['leafless'], lab
        assert lab['b']['leafless'] and not lab['b']['sliding'], lab
        assert '·' in lab['a']['lab'] and 'ДВ' in lab['a']['lab'], lab

        # подпись проёма видна и на плане, и на развёртке (один и тот же текст)
        same = await pg.evaluate("""()=>{const o=S.model.openings.find(x=>x.kind==='window');
            const txt=[]; const P={kind:'svg',T:p=>p,line(){},poly(){},circle(){},arc(){},text(p,t){txt.push(t)}};
            drawElevation(P, W(o.wall), {fs:11});
            return {elev:txt.filter(t=>/^ОК /.test(t)), label:openLabel(o)};}""")
        assert same['label'] in same['elev'], same

        # 3) пути: у каждой папки своя кнопка сброса, сброс возвращает пустое значение
        await pg.click('#bPaths'); await pg.wait_for_timeout(300)
        have = await pg.evaluate("()=>['pOutOff','pRoomsOff','pFurnOff'].every(i=>!!document.getElementById(i))")
        assert have, 'нет кнопок сброса у каждой папки'
        st = await pg.evaluate("""()=>{S.paths.rooms={}; S.paths.roomsName='Bazis'; S.paths.furn={}; S.paths.furnName='Bazis'; S.dirName='Out'; S.dir={};
            document.getElementById('pRoomsOff').click(); document.getElementById('pFurnOff').click(); document.getElementById('pOutOff').click();
            return {rooms:S.paths.roomsName, furn:S.paths.furnName, out:S.dirName, dir:!!S.dir, saved:localStorage.getItem('4meter.paths')};}""")
        assert st['rooms'] == '' and st['furn'] == '' and st['out'] == '' and not st['dir'], st
        assert 'Bazis' not in (st['saved'] or ''), st

        print('errors', errs); assert not errs
        print('t41: всё верно')
        await b.close()

asyncio.run(main())
