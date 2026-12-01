# © 2026 David Sichynava Все права защищены.
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = 'file://' + os.path.join(ROOT, 'build', '4meter.html')
import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=__import__('os').environ.get('CHROME_PATH', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width':1600,'height':950})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(APP)
        await pg.click('#bDemo'); await pg.wait_for_timeout(500)
        await pg.screenshot(path='c1.png')
        r=await pg.evaluate("""()=>{const M=S.model,out=[];
          // manual comm on wall
          const w=M.walls.find(w=>loopOf(w).name==='Спальня'&&C.wallLen(w)>3500);$('mSurf').value='wall';$('mType').value='Точечный вывод';$('mZ').value='1500';addManualComm(C.wallAt(w,1000,-50));
          $('mSurf').value='ceiling';addManualComm([w.a[0]+(w.b[0]-w.a[0])/2-300*w.out[0]*3, w.a[1]+(w.b[1]-w.a[1])/2-900*w.out[1]]);
          out.push('comms '+M.comms.length+' manual '+M.comms.filter(c=>!c.auto).length);
          // hatch on that wall + flip
          addOpening(w,2600,'hatch'); const h=M.openings.find(o=>o.kind==='hatch'); out.push('hatch '+(h.s1-h.s0)+' '+h.bottom);
          // window flip hinge
          const win=M.openings.find(o=>o.kind==='window'); S.sel={type:'open',id:win.id}; inspector(); $('iFlipH').click(); out.push('win hinge '+S.model.openings.find(o=>o.id===win.id).hinge);
          // delete a wall of bathroom
          const bw=S.model.walls.find(w=>loopOf(w).name==='Санузел'); S.sel={type:'wall',id:bw.id}; delSel(); out.push('bath walls '+S.model.loops.find(l=>l.name==='Санузел').walls.length+' closed '+S.model.loops.find(l=>l.name==='Санузел').closed);
          // delete beam
          const v=S.model.over[0]; S.sel={type:'over',id:v.id}; delSel(); out.push('over '+S.model.over.length);
          // delete auto comm
          const c=S.model.comms.find(c=>c.auto); S.sel={type:'comm',id:c.id}; delSel();
          const n1=S.model.comms.length;
          rebuild(true);
          out.push('after rebuild comms '+S.model.comms.length+'/'+n1+' manual '+S.model.comms.filter(c=>!c.auto).length+' over '+S.model.over.length+' bath '+S.model.loops.find(l=>l.name==='Санузел')?.walls.length+' hatch '+S.model.openings.filter(o=>o.kind==='hatch').length);
          return out}""")
        print(r)
        await pg.evaluate("()=>{S.sel=null;inspector();render()}")
        await pg.screenshot(path='c2.png')
        # raw line delete tool
        await pg.evaluate("()=>{setTool('rawdel')}")
        pt=await pg.evaluate("()=>{const f=S.files[0];const l=C.worldLines(f).find(l=>Math.hypot(l[3]-l[0],l[4]-l[1])>3000&&l[2]<50);const p=screenT()([(l[0]+l[3])/2,(l[1]+l[4])/2]);const r=cv.getBoundingClientRect();return [p[0]+r.left,p[1]+r.top]}")
        await pg.mouse.click(pt[0],pt[1]); await pg.wait_for_timeout(300)
        print(await pg.inner_text('#status'), await pg.evaluate("()=>S.files[0].off"))
        await pg.keyboard.press('Control+z'); await pg.wait_for_timeout(200)
        print('undo off', await pg.evaluate("()=>S.files[0].off"))
        await pg.keyboard.press('Escape')
        await pg.evaluate("()=>{setTab('v3')}"); await pg.wait_for_timeout(300); await pg.screenshot(path='c3.png')
        await pg.evaluate("()=>{const w=S.model.walls.find(w=>S.model.over.length&&loopOf(w).name==='Гостиная'&&Math.abs(w.ang-Math.PI/2)<0.1&&C.wallLen(w)>5000)||S.model.walls.find(w=>S.model.openings.some(o=>o.kind==='window'&&o.wall===w.id));S.elev=w.id;setTab('elev')}"); await pg.wait_for_timeout(300); await pg.screenshot(path='c4.png')
        print('errors',errs)
        await b.close()
asyncio.run(main())
