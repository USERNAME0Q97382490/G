# © 2026 David Sichynava Все права защищены.
# ригель по контуру одним кликом, VR-геометрия и API, папка выгрузки, телефонная раскладка
import os, asyncio, pathlib
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = 'file://' + os.path.join(ROOT, 'build', '4meter.html')
DXF = pathlib.Path(os.path.join(ROOT, 'tests', 'fixtures', 'beam_ring.dxf')).read_text(encoding='utf8')
from playwright.async_api import async_playwright
JS = r"""(t)=>{
 const o={}; const f=C.makeFile('01_Комната.dxf',t); S.files=[f]; C.assemble(S.files); rebuild(false,false);
 const M=S.model;
 // 1) ригель по контуру: один клик по линии прямоугольника 2601×78 на z≈2608
 setTool('beamc'); const n0=M.over.length;
 beamByContour([2000,-2296]);
 o.added=M.over.length-n0;
 const v=M.over[M.over.length-1];
 o.beam=[v.kind, Math.round(v.z), Math.round(C.dist(v.pts[0],v.pts[1])), Math.round(C.dist(v.pts[1],v.pts[2])), v.note];
 o.dev=+(C.angDiff(Math.atan2(v.pts[1][1]-v.pts[0][1],v.pts[1][0]-v.pts[0][0]), M.phi)*180/Math.PI).toFixed(3);
 o.inRoom=v.loop===M.loops.find(l=>l.kind==='room').id;
 setTool('select');
 // 2) VR: треугольники строятся, шейдер компилируется
 const mesh=vrMesh(M); o.tris=mesh.length/27;
 const cvx=document.createElement('canvas'); cvx.width=64; cvx.height=64;
 const gl=cvx.getContext('webgl'); o.gl=!!gl;
 if(gl){ try{ vrProgram(gl); o.shader=true; }catch(e){ o.shader=String(e.message); } }
 const vz=vrView(new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]),[0,0,0],0);
 o.view16=vz.length===16;
 // 3) API
 o.api=[typeof FM4.rooms, FM4.rooms().length, FM4.comms().length, typeof FM4.project().v, FM4.vrReady()];
 // 4) папка выгрузки: без выбранной папки файлы идут как раньше
 o.dirOff=!S.dir && typeof dirWrite==='function';
 return o}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=__import__('os').environ.get('CHROME_PATH', '/usr/bin/google-chrome'), args=['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 1600, 'height': 950})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(APP); await pg.wait_for_timeout(300)
        r = await pg.evaluate(JS, DXF); print(r)
        assert r['added'] == 1 and r['beam'][0] == 'beam', r
        assert abs(r['beam'][2] - 2601) < 8 and abs(r['beam'][3] - 78) < 8, ('габарит ригеля', r)
        assert r['beam'][1] > 2500 and r['dev'] < 0.1 and r['inRoom'], r
        assert r['tris'] > 50 and r['gl'] and r['shader'] is True and r['view16'], ('VR', r)
        assert r['api'][0] == 'function' and r['api'][1] >= 1 and r['api'][3] == 'number' and r['api'][4] is True, r
        assert r['dirOff'], r
        # телефон: панели не занимают экран, чертёж во всю ширину
        pm = await b.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
        await pm.goto(APP); await pm.click('#bDemo'); await pm.wait_for_timeout(600)
        m = await pm.evaluate("()=>({stage:$('stage').getBoundingClientRect().width, tabs:getComputedStyle($('mTabs')).display, sideOff:$('side').getBoundingClientRect().x < -50})")
        print(m)
        assert m['stage'] > 330 and m['tabs'] == 'flex' and m['sideOff'], ('телефон', m)
        await pm.click('#mL'); await pm.wait_for_timeout(300)
        m2 = await pm.evaluate("()=>({open:$('side').getBoundingClientRect().x >= -1, cls:document.body.className})")
        assert m2['open'] and 'navL' in m2['cls'], m2
        print('errors', errs); assert not errs
        await b.close()
asyncio.run(main())
