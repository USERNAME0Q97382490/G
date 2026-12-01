# © 2026 David Sichynava Все права защищены.
# языки из locales/*.json (интерфейс и листы), латинские буквы точек стен, выключатель лучей прибора
import os, re, asyncio
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = 'file://' + os.path.join(ROOT, 'build', '4meter.html')
from playwright.async_api import async_playwright

SHEET = r"""(code)=>{ document.getElementById('sLang').value=code;
 const l=FM4.sheets(); return {n:l.length, title:l[0].title, svg:l.map(x=>x.svg).join('')}; }"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=__import__('os').environ.get('CHROME_PATH', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1500, 'height': 900})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(APP); await pg.click('#bDemo'); await pg.wait_for_timeout(700)

        # 1) языки берутся из файлов локализации и видны в обоих списках
        ui = await pg.eval_on_selector('#uiLang', 's=>[...s.options].map(o=>o.value)')
        sh = await pg.eval_on_selector('#sLang', 's=>[...s.options].map(o=>o.value)')
        assert ui == ['ru', 'en', 'ka'], ui
        assert sh == ['ru', 'en', 'ka'], sh

        # 2) буквы точек по окончаниям стен — латиница, на любом языке
        for code in ('ru', 'en', 'ka'):
            abc = await pg.evaluate("(c)=>{useLang(c); const r=[0,1,2,3,24,25].map(i=>letter(i)); useLang('ru'); return r;}", code)
            assert abc == ['A', 'B', 'C', 'D', 'A1', 'B1'], (code, abc)
        assert re.match(r'^[A-Z]+\d*–[A-Z]+\d*$', await pg.evaluate("()=>wallName(S.model.walls[0])"))

        # 3) листы переводятся целиком: кириллицы в английском и грузинском листе не остаётся
        en = await pg.evaluate(SHEET, 'en')
        assert en['title'] == 'Measured survey plan', en['title']
        assert not re.search(r'[А-Яа-яЁё]', en['svg']), re.findall(r'[А-Яа-яЁё]+', en['svg'])[:5]
        assert 'WIN' in en['svg'] and 'sill' in en['svg'], 'нет подписей проёмов по-английски'
        ka = await pg.evaluate(SHEET, 'ka')
        assert not re.search(r'[А-Яа-яЁё]', ka['svg']), re.findall(r'[А-Яа-яЁё]+', ka['svg'])[:5]
        await pg.evaluate("()=>{document.getElementById('sLang').value='ru'}")

        # 4) интерфейс переключается и возвращается
        await pg.select_option('#uiLang', 'en'); await pg.wait_for_timeout(400)
        assert 'Open DXF' == (await pg.inner_text('#bOpen')).strip(), await pg.inner_text('#bOpen')
        await pg.select_option('#uiLang', 'ru'); await pg.wait_for_timeout(400)
        assert 'Открыть DXF' == (await pg.inner_text('#bOpen')).strip()

        # 5) выключатель лучей прибора на месте и не ломает модель, когда лучей нет
        n0 = await pg.evaluate("()=>S.model.walls.length")
        await pg.evaluate("()=>{const c=document.getElementById('sRays'); c.checked=true; c.onchange({target:c});}")
        await pg.wait_for_timeout(400)
        assert await pg.evaluate("()=>S.model.walls.length") == n0, 'модель изменилась от переключателя лучей'

        print('errors', errs); assert not errs
        print('t37: всё верно')
        await b.close()

asyncio.run(main())
