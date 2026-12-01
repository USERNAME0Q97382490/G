# © 2026 David Sichynava Все права защищены.
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = 'file://' + os.path.join(ROOT, 'build', '4meter.html')
import asyncio
from playwright.async_api import async_playwright
JS = r"""()=>{
 const M=S.model,out={}; const w0=M.walls[0]; const L={pts:[w0.a,w0.b],loop:w0.loop,z:2700}; out.line=L&&[Math.round(C.dist(L.pts[0],L.pts[1])),L.z];
 const before=M.over.length;
 S.view.k=0.5; setTool('beam'); const m=[(L.pts[0][0]+L.pts[1][0])/2,(L.pts[0][1]+L.pts[1][1])/2];
 out.snap1=obSnap(m).type; obClick(m); out.st1=$('status').textContent;
 // second: a wall nearest
 const W=M.walls.filter(w=>w.loop===L.loop); out.nw=[L.loop,W.length]; let best=null,bd=1e9;
 const dx=w0.b[0]-w0.a[0],dy=w0.b[1]-w0.a[1],dl=Math.hypot(dx,dy); for(const w of W){const ex=w.b[0]-w.a[0],ey=w.b[1]-w.a[1]; if(Math.abs(dx*ey-dy*ex)/(dl*Math.hypot(ex,ey))>0.01)continue; const q=C.segProj(m,w.a,w.b); if(q.d<bd&&q.d>100){bd=q.d;best=q.q}}
 if(!best) return out; out.snap2=obSnap(best).type; obClick(best); out.st2=$('status').textContent;
 const B=M.over[M.over.length-1]; out.beam=[B.kind,B.pts.length,Math.round(B.z),M.over.length-before, 0];
 setTool('podium'); $('obFree').checked=true; const c=C.centroid(M.loops.find(l=>l.id===L.loop)?.pts||W.map(w=>w.a));
 obClick([c[0]-300,c[1]-200]); obClick([c[0]+300,c[1]+400]); out.st3=$('status').textContent;
 const P=M.over[M.over.length-1]; out.pod=[P.kind,Math.round(P.z),P.pts.length];
 rebuild(true,true); out.kept=S.model.over.filter(v=>!v.auto).map(v=>v.kind);
 undo&&0; return out}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=__import__('os').environ.get('CHROME_PATH', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width':1600,'height':950})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(APP)
        await pg.click('#bDemo'); await pg.wait_for_timeout(500)
        print(await pg.evaluate(JS))
        await pg.evaluate("()=>{setTool('select'); const b=S.model.over.find(v=>!v.auto&&v.kind==='beam'); S.sel={type:'over',id:b.id}; inspector()}"); await pg.click('text=Показать всё'); await pg.wait_for_timeout(200)
        await pg.screenshot(path='ob.png')
        print('errors',errs); await b.close()
asyncio.run(main())
