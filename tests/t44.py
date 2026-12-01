# © 2026 David Sichynava Все права защищены.
# неортогональные стены: углы 68.5°, 120°, 135°, 143.5° сохраняются и подписаны на плане
import os, asyncio, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = 'file://' + os.path.join(ROOT, 'build', '4meter.html')
from playwright.async_api import async_playwright
JS = r"""()=>{
 const M=S.model, l=M.loops.find(q=>q.kind==='room');
 const sh=planSheet('План',{dims:true,legend:false},null,l)||{};
 const P=dxfPainter(1); drawPlan(P,{dims:true,fs:11});
 return {walls:M.walls.length, closed:!!l.closed, body:String(sh.body||''),
   dxfLayer:P.out.join('\n').indexOf('УГЛЫ')>=0,
   snapped:M.walls.filter(w=>w.snapped).length};
}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=__import__('os').environ.get('CHROME_PATH', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1600, 'height': 950})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(APP)
        await pg.set_input_files('#fDxf', os.path.join(ROOT, 'tests', 'fixtures', 'angles.dxf'))
        await pg.wait_for_timeout(900)
        r = await pg.evaluate(JS)
        marks = sorted(float(x) for x in re.findall(r'>(\d+(?:\.\d)?)°<', r['body']))
        print('стен', r['walls'], 'замкнут', r['closed'], 'подписанные углы', marks)
        assert not errs, errs
        assert r['walls'] == 6, r['walls']
        want = sorted([68.5, 120.0, 135.0, 216.5])   # 216.5 — внутренний угол выемки (сумма углов шестиугольника 720°)
        assert r['dxfLayer'], 'в DXF нет слоя УГЛЫ'
        assert len(marks) == 4, marks                      # ровно четыре непрямых угла
        assert all(abs(a - b) < 1.2 for a, b in zip(marks, want)), (marks, want)
        await pg.evaluate("()=>{setTab('plan')}"); await pg.wait_for_timeout(400)
        await pg.screenshot(path=os.path.join(ROOT, 'angles_plan.png'))
        await b.close()
        print('t44: всё верно')
asyncio.run(main())
