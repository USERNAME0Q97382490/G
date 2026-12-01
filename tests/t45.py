# © 2026 David Sichynava Все права защищены.
# полукруглая стена: окружность по точкам замера, замкнутый контур, одна подпись дуги
import os, asyncio, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = 'file://' + os.path.join(ROOT, 'build', '4meter.html')
from playwright.async_api import async_playwright
JS = r"""()=>{
 const M=S.model, l=M.loops.find(q=>q.kind==='room');
 const g={}; for(const w of M.walls) if(w.arcId)(g[w.arcId]=g[w.arcId]||[]).push(w);
 const k=Object.keys(g), a=k.length?g[k[0]][0]:null;
 const sh=planSheet('План',{dims:true,legend:false},null,l)||{};
 return {walls:M.walls.length, closed:!!l.closed, arcs:k.length,
   links:k.length?g[k[0]].length:0, r:a&&a.arcR, deg:a&&a.arcDeg, len:a&&a.arcLen,
   straight:M.walls.filter(w=>!w.arcId).map(w=>Math.round(C.wallLen(w))).sort((x,y)=>x-y),
   body:String(sh.body||'')};
}"""
JS2 = r"""()=>{
 const M=S.model, w0=M.walls.find(q=>q.arcId);
 S.sel={type:'wall',id:w0.id}; inspector(); $('iArcOff').click();
 const straight=M.walls.filter(q=>q.arcId).length;
 const flat=M.walls.find(q=>/выпрямлена/.test(q.note||''));
 S.sel={type:'wall',id:flat.id}; inspector(); $('iArcR').value='1400'; $('iArcOn').click();
 const g=M.walls.filter(q=>q.arcId);
 return {straight, flatLen:Math.round(C.wallLen(flat)), back:g.length, r:g[0]&&g[0].arcR,
   deg:g[0]&&g[0].arcDeg, closed:!!M.loops.find(q=>q.kind==='room').closed};
}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=__import__('os').environ.get('CHROME_PATH', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1600, 'height': 950})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(APP)
        await pg.set_input_files('#fDxf', os.path.join(ROOT, 'tests', 'fixtures', 'arc_room.dxf'))
        await pg.wait_for_timeout(1000)
        r = await pg.evaluate(JS)
        print('стен', r['walls'], 'дуг', r['arcs'], 'звеньев', r['links'],
              'R', r['r'], r['deg'], '°, по дуге', r['len'], 'прямые', r['straight'])
        assert not errs, errs
        assert r['arcs'] == 1 and r['links'] == 18, r
        assert r['closed'], 'контур с дугой не замкнулся'
        assert abs(r['r'] - 1400) <= 2 and abs(r['deg'] - 180) <= 1 and abs(r['len'] - 4398) <= 10, r
        assert r['straight'] == [2800, 4000, 4000], r['straight']
        assert re.search(r'R1400', r['body']), 'на плане нет подписи радиуса'
        # ручная работа с дугой: выпрямить и скруглить назад заданным радиусом
        man = await pg.evaluate(JS2); print('вручную:', man)
        assert man['straight'] == 0 and man['flatLen'] == 2800, man
        assert man['back'] >= 12 and man['r'] == 1400 and man['deg'] == 180 and man['closed'], man
        await pg.evaluate("()=>{setTab('plan')}"); await pg.wait_for_timeout(400)
        await pg.screenshot(path=os.path.join(ROOT, 'arc_plan.png'))
        await b.close()
        print('t45: всё верно')
asyncio.run(main())
