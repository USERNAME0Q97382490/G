# © 2026 David Sichynava Все права защищены.
# цвета по умолчанию (двери и окна розовые, коммуникации красные), логотип у левого края
# рамки листа, кнопка «Пути» на телефоне и выбор файла не только из галереи
import os, re, asyncio
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = 'file://' + os.path.join(ROOT, 'build', '4meter.html')
from playwright.async_api import async_playwright
JS = r"""()=>{
 const M=S.model, l=M.loops.find(q=>q.kind==='room');
 const sh=planSheet('План',{dims:true,comms:true},null,l)||{};
 const P=dxfPainter(1); drawPlan(P,{dims:true,comms:true,fs:11});
 const dxf=P.out.join('\n');
 return {open:COL.door+'|'+COL.win, comm:COL.comm,
   base:[view3dBase().door.join(','), view3dBase().comm.join(',')],
   pink:(sh.body.match(/#ef3cbf/gi)||[]).length, red:(sh.body.match(/#e02b2b/gi)||[]).length,
   dxfPink:(dxf.match(/15678399|15678143/g)||[]).length};
}"""
JS_LOGO = r"""()=>{
 const all=sheets().join('\n');            /* логотип ставит штамп, а не рисунок плана */
 const m=/<image[^>]*?x="([\d.]+)"[^>]*?y="([\d.]+)"/.exec(all)||[];
 return {x:+m[1], y:+m[2], n:(all.match(/<image/g)||[]).length, has:!!m.length};
}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=__import__('os').environ.get('CHROME_PATH', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1600, 'height': 950})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(APP); await pg.click('#bDemo'); await pg.wait_for_timeout(900)
        await pg.evaluate("()=>{window.view3dBase=()=>({door:[239,60,191],comm:[224,43,43]})}")
        r = await pg.evaluate(JS); print('цвета:', r)
        assert not errs, errs
        assert r['open'] == '#ef3cbf|#ef3cbf', r['open']        # двери и окна — розовые (клавиша 6)
        assert r['comm'] == '#e02b2b', r['comm']                 # коммуникации — красные (клавиша 5)
        assert r['pink'] > 0 and r['red'] > 0, r
        # логотип: у левого края рамки листа (рамка от 10, внутренняя от 11.2)
        await pg.set_input_files('#fLogo', os.path.join(ROOT, 'tests', 'fixtures', 'logo.png'))
        await pg.wait_for_timeout(1200)
        lg = await pg.evaluate(JS_LOGO); print('логотип:', lg)
        assert lg['has'], 'логотипа нет на листе'
        assert 11.2 <= lg['x'] <= 13.5, lg
        await pg.screenshot(path=os.path.join(ROOT, 'colors_plan.png'))
        # телефон: «Пути» видна, у выбора DXF нет ограничения по типу файла
        ph = await b.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
        await ph.goto(APP); await ph.click('#bDemo'); await ph.wait_for_timeout(900)
        vis = await ph.is_visible('#bPaths')
        acc = await ph.eval_on_selector('#fDxf', 'el => el.getAttribute("accept")')
        print('телефон: кнопка «Пути» видна:', vis, '· accept у выбора DXF:', acc)
        assert vis, 'на телефоне не видно кнопки «Пути»'
        assert acc is None, f'на телефоне выбор DXF ограничен типом: {acc}'
        await ph.screenshot(path=os.path.join(ROOT, 'phone_paths.png'))
        await b.close()
        print('t47: всё верно')
asyncio.run(main())
