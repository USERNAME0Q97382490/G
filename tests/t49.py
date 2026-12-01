# © 2026 David Sichynava Все права защищены.
# свои элементы (ниша, стенд, свой элемент) и материал: вид меняется, название своё,
# стену такой элемент не прорезает
import os, asyncio
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = 'file://' + os.path.join(ROOT, 'build', '4meter.html')
from playwright.async_api import async_playwright
JS = r"""()=>{
 const M=S.model, o=M.openings.find(q=>q.kind==='window');
 const before=C.solids(M,S.cfg).filter(F=>F.tag===o.wall).length;
 S.sel={type:'open',id:o.id}; inspector();
 const fields=[!!$('iTitle'), !!$('iMat'), [...$('iK').options].map(x=>x.value)];
 $('iK').value='stand'; $('iK').onchange({target:$('iK')});
 $('iTitle').value='Стенд под ТВ'; $('iMat').value='ГКЛ';
 $('iSub').value='Стенд под ТВ';
 $('iApply').click();
 const q=S.model.openings.find(x=>x.id===o.id);
 const after=C.solids(S.model,S.cfg).filter(F=>F.tag===q.wall).length;
 const lbl=openLabel(q,true);
 // подпись на развёртке и на плане совпадает
 const P=dxfPainter(1); drawPlan(P,{dims:true,openLabels:true,fs:11});
 const dxf=P.out.join('\n');
 // стена остаётся сплошной: элемент поверхностный
 const surf=C.surfOpen(q);
 // добавить элемент самому
 const w=S.model.walls.find(x=>x.loop===S.model.loops.find(l=>l.kind==='room').id);
 const n0=S.model.openings.length; addOpening(w, C.wallLen(w)/2, 'niche');
 const nich=S.model.openings[S.model.openings.length-1];
 return {fields, kind:q.kind, sub:q.sub, title:q.title, mat:q.mat, lbl, surf,
   wallSolid:[before, after], inDxf:dxf.indexOf('Стенд под ТВ')>=0,
   added:S.model.openings.length-n0, nicheKind:nich&&nich.kind, nicheW:nich&&Math.round(nich.s1-nich.s0)};
}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=__import__('os').environ.get('CHROME_PATH', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1600, 'height': 950})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(APP); await pg.click('#bDemo'); await pg.wait_for_timeout(900)
        r = await pg.evaluate(JS); print(r)
        assert not errs, errs
        assert r['fields'][0] and r['fields'][1], 'нет полей названия и материала'
        for k in ('door', 'window', 'passage', 'hatch', 'niche', 'stand', 'other'):
            assert k in r['fields'][2], (k, r['fields'][2])
        assert r['kind'] == 'stand' and r['title'] == 'Стенд под ТВ' and r['mat'] == 'ГКЛ', r
        assert r['lbl'].startswith('Стенд под ТВ') and 'ГКЛ' in r['lbl'], r['lbl']
        assert r['lbl'].count('Стенд под ТВ') == 1, 'название дублируется в подписи: ' + r['lbl']
        assert r['surf'] is True, 'стенд не должен прорезать стену'
        # стена перестала резаться на куски вокруг проёма — значит стала сплошной
        assert r['wallSolid'][1] < r['wallSolid'][0], r['wallSolid']
        assert r['inDxf'], 'своего названия нет на плане'
        assert r['added'] == 1 and r['nicheKind'] == 'niche' and 500 <= r['nicheW'] <= 3000, r
        await pg.screenshot(path=os.path.join(ROOT, 'stand_plan.png'))
        await b.close()
        print('t49: всё верно')
asyncio.run(main())
