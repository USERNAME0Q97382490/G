# © 2026 David Sichynava Все права защищены.
# 12.2: вписывание в рамку, язык листов (русский/грузинский), отчёт без счётчиков, PDF-архив на грузинском
import os, re, zipfile, io, asyncio
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = 'file://' + os.path.join(ROOT, 'build', '4meter.html')
FIX = os.path.join(ROOT, 'tests', 'fixtures')
CHECK = """()=>{const out=[];for(const s of withLang(()=>sheetList().map(x=>({or:x.or,body:x.body,title:x.title})))){
 const G=s.or==='p'?SHEET_P:SHEET_L;const d=document.createElement('div');d.style.cssText='position:absolute;left:0;top:0;visibility:hidden';
 d.innerHTML=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${G.W} ${G.H}" width="${G.W}mm" height="${G.H}mm">${s.body}</svg>`;document.body.appendChild(d);
 const r=d.firstChild.getBoundingClientRect();let bad=0,w=0;const k=r.width/G.W;
 for(const e of d.querySelectorAll('path,line,circle,text,image')){const b=e.getBoundingClientRect();if(!b.width&&!b.height)continue;
  const x0=(b.left-r.left)/k,y0=(b.top-r.top)/k,x1=(b.right-r.left)/k,y1=(b.bottom-r.top)/k;
  if(x0<G.x0-1||y0<G.y0-1||x1>G.x1+1||y1>G.y1+1){bad++;w=Math.max(w,G.x0-x0,G.y0-y0,x1-G.x1,y1-G.y1)}}
 out.push([s.title,bad,Math.round(w*10)/10]);d.remove()}return out}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=__import__('os').environ.get('CHROME_PATH', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width':1500,'height':950}, accept_downloads=True)
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(APP)
        for name in ['demo','big','niche']:
            if name=='demo': await pg.click('#bDemo')
            else: await pg.set_input_files('#fDxf', os.path.join(FIX, name + '.dxf'))
            await pg.wait_for_timeout(900)
            for lang in ['ru','ka']:
                await pg.evaluate("l=>{document.getElementById('sLang').value=l}", lang)
                res = await pg.evaluate(CHECK)
                bad = [r for r in res if r[1] > 0]
                print(name, lang, 'листов', len(res), 'вылезают за поле:', len(bad), bad[:3])
        # язык и отчёт
        await pg.click('#bDemo'); await pg.wait_for_timeout(800)
        await pg.evaluate("()=>{document.getElementById('sLang').value='ka'}")
        t = await pg.evaluate("()=>withLang(()=>sheetList().map(s=>s.group+'|'+s.title).slice(0,6))")
        print(t)
        left = await pg.evaluate("()=>withLang(()=>{const l=sheetList();const all=l.map((s,i)=>sheetSVG(s,i,l.length).replace(/<[^>]+>/g,' ')).join(' ');return [...new Set(all.match(/[А-Яа-яЁё]{3,}/g)||[])].slice(0,25)})")
        print('кириллица в листах на грузинском (допустимо только пользовательское):', left)
        rep = await pg.evaluate("()=>reportSVG()")
        txt = re.sub(r'<[^>]+>', ' ', rep)
        print('отчёт: двери/ригели/коммуникации нет →', not re.search(r'Двери|Ригел|Коммуникац|კარები|კომუნიკაც|კოჭ', txt))
        async with pg.expect_download(timeout=120000) as d: await pg.click('#bPdf')
        dl = await d.value; path = await dl.path(); z = zipfile.ZipFile(path); nm = z.namelist()
        print('архив:', nm[:4], '… всего', len(nm))
        pdf = z.read(nm[0]); print('PDF', len(pdf)//1024, 'КБ, страниц', len(re.findall(rb'/Type /Page\b', pdf)))
        print('errors', errs); await b.close()
asyncio.run(main())
