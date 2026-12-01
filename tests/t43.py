# © 2026 David Sichynava Все права защищены.
# метки коммуникаций не мигают при повороте 3D; масштаб и перенос мебели; полностью переведённая страница
import os, asyncio
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = 'file://' + os.path.join(ROOT, 'build', '4meter.html')
FURN = os.path.join(ROOT, 'tests', 'fixtures', 'furn_table.dxf')
from playwright.async_api import async_playwright

SCAN = r"""()=>{ const out=[], seen=new Set();
  const walk=n=>{ for(const c of n.childNodes){
    if(c.nodeType===3){ const t=c.textContent.trim(); if(/[А-Яа-яЁё]/.test(t)&&!seen.has(t)){seen.add(t); out.push(((c.parentElement.closest('[id]')||{}).id||'')+' | '+t.slice(0,60));} }
    else if(c.nodeType===1 && c.tagName!=='SCRIPT' && c.tagName!=='STYLE') walk(c); } };
  walk(document.body);
  document.querySelectorAll('[title],[placeholder]').forEach(e=>{ for(const a of ['title','placeholder']){ const v=e.getAttribute(a); if(v&&/[А-Яа-яЁё]/.test(v)) out.push('@'+(e.id||e.tagName)+'.'+a); }});
  return out; }"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=__import__('os').environ.get('CHROME_PATH', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1500, 'height': 900})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(APP); await pg.click('#bDemo'); await pg.wait_for_timeout(800)

        # 1) метки коммуникаций не мигают: за полный оборот ни одного переключения
        await pg.evaluate("()=>setTab('v3')"); await pg.wait_for_timeout(400)
        seq = []
        for i in range(24):
            await pg.evaluate("(y)=>{S.v3.yaw=y; S.v3.pitch=0.45; render();}", -3.14159 + i * 6.2832 / 24)
            await pg.wait_for_timeout(40)
            seq.append(set(await pg.evaluate("()=>drawn3D.ids")))
        ids = set().union(*seq)
        flips = sum(sum(1 for k in range(1, len(seq)) if (i in seq[k]) != (i in seq[k - 1])) for i in ids)
        assert ids and flips == 0, ('метки мигают при повороте', flips, len(ids))
        # строгий режим прячет метки с изнанки — там переключения допустимы
        await pg.evaluate("()=>{document.getElementById('v3CommBack').checked=true; render();}")
        await pg.wait_for_timeout(120)
        strict = len(await pg.evaluate("()=>drawn3D.ids"))
        assert strict <= len(ids), (strict, len(ids))
        await pg.evaluate("()=>{document.getElementById('v3CommBack').checked=false; render();}")

        # 2) мебель: масштаб и перенос
        await pg.evaluate("()=>setTab('plan')")
        await pg.set_input_files('#fFurn', FURN); await pg.wait_for_timeout(700)
        r = await pg.evaluate("""()=>{const rm=S.model.loops.find(l=>l.kind==='room'); furnAdd(S.furn[0],[rm.cen[0],rm.cen[1]]);
            const v=S.model.furn[0], B=()=>{const b=furnBox(furnWorld(v)); return [Math.round(b.x1-b.x0), Math.round(b.y1-b.y0), Math.round((b.x0+b.x1)/2), Math.round((b.y0+b.y1)/2)];};
            const a=B(); v.scale=2; const c=B(); v.scale=0.5; const d=B(); v.scale=1;
            const p0=[...v.p]; v.p=[p0[0]+1000, p0[1]-500]; const e=B(); v.p=p0;
            return {a,c,d,e,p0:[Math.round(p0[0]),Math.round(p0[1])]};}""")
        assert r['c'][0] == r['a'][0] * 2 and r['d'][0] == round(r['a'][0] / 2), r
        assert r['e'][2] - r['p0'][0] == 1000 and r['e'][3] - r['p0'][1] == -500, r
        # кнопки масштаба в свойствах
        sz = await pg.evaluate("""()=>{S.sel={type:'furn',id:S.model.furn[0].id}; inspector();
            const before=S.model.furn[0].scale||1; document.getElementById('fuP').click();
            const after=S.model.furn[0].scale; document.getElementById('fu1').click();
            return {before, after, back:S.model.furn[0].scale};}""")
        assert sz['after'] > sz['before'] and sz['back'] == 1, sz

        # 3) каталог: полный список из файлов и переименование
        cat = await pg.evaluate("""()=>{const it=S.furn[0]; const inp=document.querySelector('[data-fname]');
            inp.value='Мой стол'; inp.onchange(); return {name:S.furn[0].name, btn:!!document.getElementById('furnAllBtn')};}""")
        assert cat['name'] == 'Мой стол' and cat['btn'], cat

        # 4) страница полностью на английском и на грузинском
        for lang in ('en', 'ka'):
            await pg.select_option('#uiLang', lang); await pg.wait_for_timeout(500)
            await pg.evaluate("""()=>{document.querySelectorAll('details').forEach(d=>d.open=true);
                S.sel={type:'wall',id:S.model.walls[0].id}; inspector(); panels(); status('Проект открыт.');}""")
            await pg.wait_for_timeout(300)
            left = await pg.evaluate(SCAN)
            assert not left, (lang, left[:6])
            assert await pg.evaluate("()=>document.getElementById('status').textContent") != 'Проект открыт.', lang
        await pg.select_option('#uiLang', 'ru')

        print('errors', errs); assert not errs
        print('t43: всё верно')
        await b.close()

asyncio.run(main())
