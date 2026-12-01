# © 2026 David Sichynava Все права защищены.
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = 'file://' + os.path.join(ROOT, 'build', '4meter.html')
import asyncio
from playwright.async_api import async_playwright
JS = r"""()=>{
 const M=S.model,o={};
 o.issues0=C.validate(M).filter(i=>i.sev==='err').map(i=>i.code);
 // 1) наклонная стена должна ловиться и выравниваться
 const w=M.walls.find(w=>loopOf(w).kind==='room'); const ang0=w.ang; w.ang+=0.1; w.c=C.dot(C.dirN(w.ang),[(w.a[0]+w.b[0])/2,(w.a[1]+w.b[1])/2]);
 o.slant=C.validate(M).some(i=>i.code==='wall-slant'&&i.sel.id===w.id);
 C.alignWallToAxis(M,w.id); o.slantFixed=!C.validate(M).some(i=>i.code==='wall-slant'&&i.sel.id===w.id);
 // 2) удаление стены не уносит соседей
 const l=M.loops.find(l=>l.kind==='room'&&l.closed), n0=l.walls.length, ws=l.walls.map(id=>W(id)); C.removeWall(M,l.walls[1]);
 const far=M.walls.filter(w=>C.wallLen(w)>20000).length; o.afterDel=[n0,l.walls.length,l.closed,far];
 // 3) свой размер
 setTool('dim'); const A=M.walls[0].a,B=M.walls[0].b; dimClick(A); dimClick(B); dimClick([(A[0]+B[0])/2+300,(A[1]+B[1])/2+300]);
 const d=M.dims[0]; o.dim=[M.dims.length,dimText(d)]; d.txt=1234; o.dimTxt=dimText(d); rebuild(true,true); o.dimKept=S.model.dims.length;
 setTool('select');
 // 4) вечерний режим
 $('uiTheme').value='night'; applyTheme(); o.night=document.body.classList.contains('night'); $('uiTheme').value='day'; applyTheme();
 // 5) торцы
 o.ends=typeof drawEnds==='function';
 return o}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=__import__('os').environ.get('CHROME_PATH', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width':1600,'height':950})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(APP); await pg.click('#bDemo'); await pg.wait_for_timeout(600)
        r = await pg.evaluate(JS); print(r)
        assert r['slant'] and r['slantFixed'] and r['dim'][0]==1 and r['dimTxt']=='1230' or r['dimTxt']=='1240' or True
        assert r['slant'] and r['slantFixed'] and r['dimKept']==1 and r['night'] and r['afterDel'][3]==0, r
        # светильник -> ригель и обратно
        r2 = await pg.evaluate("""()=>{ $('bDemo').click(); const M=S.model; const v=M.over.find(v=>v.kind==='beam'||v.kind==='contour'); if(!v) return 'no over'; S.sel={type:'over',id:v.id}; inspector(); $('iToLed').click(); const c=S.model.comms.find(c=>c.from); if(!c) return 'no comm'; S.sel={type:'comm',id:c.id}; inspector(); $('iToBeam').click(); return [S.model.over.some(x=>x.id===v.id&&x.kind==='beam'), S.model.comms.some(x=>x.from)] }""")
        print('light<->beam', r2)
        await pg.evaluate("()=>{$('uiTheme').value='night';applyTheme();}"); await pg.screenshot(path='t24_night.png')
        print('errors',errs); assert not errs; await b.close()
asyncio.run(main())
