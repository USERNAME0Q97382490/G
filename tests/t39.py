# © 2026 David Sichynava Все права защищены.
# окраска элементов (план, 3D, DXF, OBJ), «не определено» крупнее и фиолетовым,
# мебель из каталога на плане и в 3D, кнопка «Пути», ряд видов слева, без подписи «1 px = …»
import os, re, zipfile, asyncio
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = 'file://' + os.path.join(ROOT, 'build', '4meter.html')
FURN = os.path.join(ROOT, 'tests', 'fixtures', 'furn_table.dxf')
from playwright.async_api import async_playwright

PAINT = r"""()=>{ const M=S.model;
 S.sel={type:'wall',id:M.walls[0].id}; paintSel('#2563eb');
 S.sel={type:'open',id:M.openings[0].id}; paintSel('#e02b2b');
 S.sel={type:'comm',id:M.comms[0].id}; paintSel('#17a05c');
 S.sel={type:'furn',id:M.furn[0].id}; paintSel('#ef8a17');
 S.sel=null; changed();
 return {wall:M.walls[0].col, open:M.openings[0].col, comm:M.comms[0].col, furn:M.furn[0].col}; }"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=__import__('os').environ.get('CHROME_PATH', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1500, 'height': 900}, accept_downloads=True)
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(APP); await pg.click('#bDemo'); await pg.wait_for_timeout(800)

        # 1) разметка: ряд видов ушёл влево под «Открыть DXF», подписи «1 px = …» нет, кнопка «Пути» на месте
        box = await pg.evaluate("""()=>{const t=document.querySelector('[data-tab=v3]').getBoundingClientRect(),
            o=document.getElementById('bOpen').getBoundingClientRect(), p=document.getElementById('bPaths').getBoundingClientRect();
            return {v3:[t.left,t.right], open:[o.left,o.right], paths:[p.right,p.bottom], w:innerWidth, h:innerHeight};}""")
        assert box['v3'][0] < box['open'][1] and box['v3'][1] > box['open'][0], ('кнопка 3D не под «Открыть DXF»', box)
        assert box['w'] - box['paths'][0] < 40 and box['h'] - box['paths'][1] < 40, ('кнопка «Пути» не в правом нижнем углу', box)
        assert await pg.evaluate("()=>!document.getElementById('zoomInfo')"), 'подпись «1 px = …» осталась'

        # 2) каталог мебели: вид сверху, метры в миллиметры, постановка на план
        await pg.set_input_files('#fFurn', FURN); await pg.wait_for_timeout(700)
        cat = await pg.evaluate("()=>S.furn.map(x=>({n:x.name,w:x.w,d:x.d,plan:x.plan!==false}))")
        plan = [c for c in cat if c['plan']]
        assert len(cat) == 2 and len(plan) == 1, cat          # в каталоге оба вида, на план идёт вид сверху
        assert plan[0]['w'] == 1250 and plan[0]['d'] == 2000, plan
        r = await pg.evaluate("""()=>{const l=S.model.loops.filter(x=>x.kind==='room').sort((a,b)=>b.area-a.area)[0];
            furnAdd(S.furn.find(x=>x.plan!==false),[l.cen[0],l.cen[1]]); return {n:S.model.furn.length, sel:S.sel&&S.sel.type};}""")
        assert r['n'] == 1 and r['sel'] == 'furn', r

        # 3) окраска видна в модели и держится после перестроения плана
        cols = await pg.evaluate(PAINT)
        assert cols == {'wall': '#2563eb', 'open': '#e02b2b', 'comm': '#17a05c', 'furn': '#ef8a17'}, cols
        keep = await pg.evaluate("()=>{rebuild(true,true); return {wall:S.model.walls[0].col, furn:(S.model.furn||[]).length};}")
        assert keep['wall'] == '#2563eb' and keep['furn'] == 1, ('перестроение потеряло цвет или мебель', keep)

        # 4) «не определено»: тёмно-фиолетовый и крупнее
        unk = await pg.evaluate("""()=>{const c=S.model.comms[1]; c.type='Точка (уточнить)'; codes(); render();
            return {unknown:unknownComm(c), col:COL.unk};}""")
        assert unk['unknown'] and unk['col'] == '#4b0d6b', unk

        # 5) DXF 2D и 3D: истинный цвет 420 и слои мебели
        async with pg.expect_download() as d: await pg.click('#bDxf')
        t2 = open(await (await d.value).path(), 'rb').read().decode('cp1251', 'replace')
        async with pg.expect_download() as d: await pg.click('#bDxf3')
        t3 = open(await (await d.value).path(), 'rb').read().decode('cp1251', 'replace')
        cols2 = set(re.findall(r'\r?\n\s*420\r?\n(\d+)', t2))
        for c in ('#2563eb', '#e02b2b', '#17a05c', '#ef8a17', '#4b0d6b'):
            assert str(int(c[1:], 16)) in cols2, ('цвета нет в DXF 2D: ' + c, sorted(cols2))
        assert 'МЕБЕЛЬ' in t2 and '3D_МЕБЕЛЬ' in t3, 'нет слоёв мебели'
        assert re.search(r'\r?\n\s*420\r?\n', t3), 'в DXF 3D нет истинного цвета'

        # 6) OBJ + MTL
        async with pg.expect_download() as d: await pg.click('#bObj')
        z = zipfile.ZipFile(await (await d.value).path())
        names = z.namelist()
        assert any(n.endswith('.obj') for n in names) and any(n.endswith('.mtl') for n in names), names
        obj = z.read([n for n in names if n.endswith('.obj')][0]).decode('utf8')
        mtl = z.read([n for n in names if n.endswith('.mtl')][0]).decode('utf8')
        assert obj.count('\nv ') > 100 and obj.count('\nf ') > 50 and 'mtllib' in obj, 'OBJ пуст'
        assert mtl.count('newmtl') >= 4 and '0.937 0.541 0.090' in mtl, 'в MTL нет цвета мебели'

        # 7) сохранение проекта уносит мебель и цвета
        rt = await pg.evaluate("""()=>{const m=JSON.parse(JSON.stringify(projectData()));
            return {furn:(m.model.furn||[]).length, col:m.model.walls[0].col};}""")
        assert rt['furn'] == 1 and rt['col'] == '#2563eb', rt

        print('errors', errs); assert not errs
        print('t39: всё верно')
        await b.close()

asyncio.run(main())
