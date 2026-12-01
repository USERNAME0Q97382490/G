# © 2026 David Sichynava Все права защищены.
# лист помещения — только его элементы; построение ригеля по непараллельной линии; доворот к осям
import os, asyncio
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = 'file://' + os.path.join(ROOT, 'build', '4meter.html')
from playwright.async_api import async_playwright
JS = r"""()=>{
 const o={}, M=S.model;
 const rooms=M.loops.filter(l=>l.kind==='room'&&l.closed).sort((a,b)=>b.area-a.area);
 const A=rooms[0], B=rooms[1];
 // 1) коммуникация соседней комнаты, по ошибке приписанная этой, на лист не попадает
 const dOf=p=>{const pl=C.loopPoly(A,M.walls);let d=1e9;for(let i=0;i<pl.length;i++)d=Math.min(d,C.segProj(p,pl[i],pl[(i+1)%pl.length]).d);return C.inside(p,pl)?0:d;};
 // держатель штор в соседней комнате, но по ошибке приписанный этой
 const far={id:'cfar',type:'Держатель штор',typed:true,auto:false,surface:'ceiling',loop:A.id,p:[...B.cen],z:B.h,w:60,h:60,ext:1,shape:'вручную'};
 M.comms.push(far); o.farDist=Math.round(dOf(far.p));
 const sm=subModel(A);
 o.commKept=sm.comms.some(c=>c.id===far.id);
 const sheet=sheetList().find(q=>/план 2D/.test(q.title)&&q.title.startsWith(A.name));
 o.onSheet=!!sheet && /Дш/.test(sheet.body);
 // 2) ригель, нарисованный далеко, но приписанный помещению — тоже не на листе
 const v={id:'vfar',kind:'beam',loop:A.id,pts:[[A.cen[0]+40000,A.cen[1]],[A.cen[0]+42000,A.cen[1]],[A.cen[0]+42000,A.cen[1]+200],[A.cen[0]+40000,A.cen[1]+200]],z:2400,h:2700};
 M.over.push(v); o.overKept=subModel(A).over.some(q=>q.id==='vfar');
 o.overOwn=subModel(A).over.length;
 M.over=M.over.filter(q=>q!==v);
 // 3) ригель по непараллельной второй линии строится, а не ругается
 const w=M.walls.find(q=>q.loop===A.id), u=C.wallU(w), n=w.out;
 const a1=C.wallAt(w,400,0), b1=C.wallAt(w,2400,0);
 setTool('beam');
 obClick(a1);                                        // первая привязка — точка на стене
 const before=M.over.length;
 const p2=[a1[0]+n[0]*(-300)+u[0]*1200, a1[1]+n[1]*(-300)+u[1]*1200];
 obClick(p2);
 o.built=M.over.length===before+1;
 const nv=M.over[M.over.length-1];
 // 3b) первый клик по стене допустим (раньше — «Начните с линии замера»)
 setTool('beam'); OB.first=null;
 const wmid=C.wallAt(w, C.wallLen(w)*0.5, 0); obClick(wmid); o.wallStart=!!OB.first;
 setTool('beam');
 // 4) доворот к осям: сторона ригеля параллельна осям объекта
 const ang=Math.atan2(nv.pts[1][1]-nv.pts[0][1],nv.pts[1][0]-nv.pts[0][0]);
 o.dev=+(C.angDiff(ang,M.phi)*180/Math.PI).toFixed(3);
 // 5) наклонный прямоугольник доворачивается snapRect
 const sk=snapRect([[0,0],[4000,80],[4000,280],[0,200]]);
 o.snapped=+(C.angDiff(Math.atan2(sk[1][1]-sk[0][1],sk[1][0]-sk[0][0]), M.phi)*180/Math.PI).toFixed(3);
 setTool('select');
 return o}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=__import__('os').environ.get('CHROME_PATH', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1600, 'height': 950})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(APP); await pg.click('#bDemo'); await pg.wait_for_timeout(600)
        r = await pg.evaluate(JS); print(r)
        assert r['farDist'] > 1000 and r['commKept'] is False and r['onSheet'] is False, ('чужая коммуникация попала на лист помещения', r)
        assert r['overKept'] is False, ('далёкий ригель попал на лист помещения', r)
        assert r['wallStart'], ('первый клик по стене должен приниматься', r)
        assert r['built'], ('ригель по непараллельной линии не построился', r)
        assert r['dev'] < 0.05, ('ригель не довёрнут к осям объекта', r)
        assert r['snapped'] < 0.05, ('snapRect не довернул наклонный прямоугольник', r)
        print('errors', errs); assert not errs
        await b.close()
asyncio.run(main())
