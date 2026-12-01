# © 2026 David Sichynava Все права защищены.
# правая кнопка — отмена построения и выход из инструмента (отмены действия на ней больше нет),
# удлинение стены из свойств, сжатие длинных подписей при отдалении
import os, re, asyncio
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = 'file://' + os.path.join(ROOT, 'build', '4meter.html')
from playwright.async_api import async_playwright
JS = r"""()=>{
 const o={}, M=S.model;
 // 1) удлинение стены кнопками в свойствах
 const l=M.loops.find(l=>l.kind==='room'&&l.closed), w=M.walls.find(w=>w.loop===l.id);
 S.sel={type:'wall',id:w.id}; inspector();
 o.hasBtns=!!($('iExtA')&&$('iExtB')&&$('wExt'));
 const L0=Math.round(C.wallLen(W(w.id))); $('wExt').value='250'; $('iExtB').click();
 o.ext=[L0, Math.round(C.wallLen(W(w.id)))];
 // 2) правая кнопка НЕ отменяет действие: длина стены остаётся изменённой
 cv.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
 o.afterRight=Math.round(C.wallLen(W(w.id)));
 // 3) правая кнопка сначала снимает незаконченное построение, потом инструмент
 setTool('beam'); obClick([l.cen[0],l.cen[1]]); o.obFirst=!!OB.first;
 cv.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true})); o.obCleared=!OB.first&&S.tool==='beam';
 cv.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true})); o.toolOff=S.tool==='select';
 return o}"""
LAB = r"""(k)=>{ const M=S.model;
 const big=M.loops.filter(q=>q.kind==='room').sort((a,b)=>b.area-a.area)[0];
 if(!/DEMOCO/.test(big.name)) big.name='#000, 01.01.2026, DEMOCO, Democity, Synthetic Demonstrat Lane, №1, '+big.name;
 S.view.k=k; window.__lw=[]; render(); return new Promise(res=>requestAnimationFrame(()=>requestAnimationFrame(()=>res(window.__lw.slice())))); }"""
HOOK = r"""()=>{ window.__lw=[];
 const F=CanvasRenderingContext2D.prototype.fillText;
 CanvasRenderingContext2D.prototype.fillText=function(t,x,y){ if(/DEMOCO/.test(t)) window.__lw.push([this.font, t.length, t]); return F.apply(this,arguments); };
 window.lastLabelWidths=()=>window.__lw.slice(); }"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=__import__('os').environ.get('CHROME_PATH', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1600, 'height': 950})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(APP); await pg.click('#bDemo'); await pg.wait_for_timeout(600)
        await pg.evaluate(HOOK)
        r = await pg.evaluate(JS); print(r)
        await pg.click('#bFit'); await pg.wait_for_timeout(200)
        kfit = await pg.evaluate("()=>S.view.k")
        r['near'] = await pg.evaluate(LAB, kfit); await pg.wait_for_timeout(150)
        r['far'] = await pg.evaluate(LAB, kfit*0.22); await pg.wait_for_timeout(150)
        print('подписи:', r['near'][:2], '→', r['far'][:2])
        assert r['hasBtns'], r
        assert r['ext'][1] == r['ext'][0] + 250, r
        assert r['afterRight'] == r['ext'][1], ('правая кнопка не должна отменять действие', r)
        assert r['obFirst'] and r['obCleared'] and r['toolOff'], r
        assert r['far'] and r['near'], r
        sz = lambda e: float(re.search(r'([\d.]+)px', e[0]).group(1))
        assert sz(r['far'][0]) <= sz(r['near'][0]) and r['far'][0][1] < r['near'][0][1], ('подпись не сжалась и не укоротилась', r['near'][:2], r['far'][:2])
        print('errors', errs); assert not errs
        await b.close()
asyncio.run(main())
