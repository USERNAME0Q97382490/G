# © 2026 David Sichynava Все права защищены.
# стенной ригель по трём точкам и свои типы элементов
import os, asyncio
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = 'file://' + os.path.join(ROOT, 'build', '4meter.html')
from playwright.async_api import async_playwright
JS = r"""()=>{
 const o={}, M=S.model;
 const l=M.loops.find(q=>q.kind==='room'&&q.closed), w=M.walls.find(q=>q.loop===l.id);
 const a=C.wallAt(w,300,0), b=C.wallAt(w,1100,0), inn=[-w.out[0],-w.out[1]];
 setTool('wbeam'); o.tool=S.tool;
 wbClick(a); o.after1=WB.pts.length;
 wbClick(b); o.after2=WB.pts.length;
 wbClick([(a[0]+b[0])/2+inn[0]*400, (a[1]+b[1])/2+inn[1]*400]);
 const v=M.over[M.over.length-1];
 o.made=[v.kind, v.name, v.pts.length, v.loop===l.id, v.z>0 && v.z<=l.h];
 o.cleared=WB.pts.length;
 // правая кнопка снимает незаконченное построение
 wbClick(a); cv.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
 o.rightCancel=[WB.pts.length, S.tool];
 // свой тип элемента
 S.sel={type:'over',id:v.id}; inspector(); o.hasNew=!!$('iNewOver'); $('iNewOver').click();
 $('ntoName').value='Ригель стенный под окном'; $('ntoKind').value='wall'; $('ntoOk').click();
 o.named=S.model.over.find(q=>q.id===v.id).name;
 o.saved=JSON.parse(localStorage.getItem('4meter.overTypes')||'[]').length;
 inspector(); o.inList=[...$('iVk').options].some(x=>/под окном/.test(x.textContent));
 // тип переживает перестроение
 rebuild(true,true); const v2=S.model.over.find(q=>q.kind==='wall');
 o.afterRebuild=[!!v2, v2&&v2.name];
 setTool('select');
 return o}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=__import__('os').environ.get('CHROME_PATH', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1600, 'height': 950})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(APP); await pg.click('#bDemo'); await pg.wait_for_timeout(600)
        r = await pg.evaluate(JS); print(r)
        assert r['tool'] == 'wbeam' and r['after1'] == 1 and r['after2'] == 2, r
        assert r['made'] == ['wall', 'Ригель стенный', 4, True, True], r
        assert r['cleared'] == 0, r
        assert r['rightCancel'] == [0, 'wbeam'], ('правая кнопка должна снять точки, но не инструмент', r)
        assert r['hasNew'] and r['named'] == 'Ригель стенный под окном' and r['saved'] >= 1 and r['inList'], r
        assert r['afterRebuild'][0] and r['afterRebuild'][1] == 'Ригель стенный под окном', r
        print('errors', errs); assert not errs
        await b.close()
asyncio.run(main())
