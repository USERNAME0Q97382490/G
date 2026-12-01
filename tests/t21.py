# © 2026 David Sichynava Все права защищены.
import os, re, zipfile, io
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = 'file://' + os.path.join(ROOT, 'build', '4meter.html')
FIX = os.path.join(ROOT, 'tests', 'fixtures')
import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=__import__('os').environ.get('CHROME_PATH', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width':1500,'height':950}, accept_downloads=True)
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(APP); await pg.click('#bDemo'); await pg.wait_for_timeout(800)
        print('СПИСОК ЛИСТОВ (первые по группам):')
        r = await pg.evaluate("()=>{const L=sheetList();const out={};for(const s of L){(out[s.group]=out[s.group]||[]).push(s.or+' '+s.title)}return out}")
        for g,v in r.items(): print(' ',g,'→',v[:4],'… всего',len(v))
        # переименование файла и папки
        print(await pg.evaluate("()=>{const f=S.files[0];renameFile(0,'Прихожая-холл');return [C.roomBase(S.files[0]),S.model.loops.filter(l=>l.kind==='room').map(l=>l.name)]}"))
        await pg.wait_for_timeout(200)
        print('dirs', await pg.evaluate("()=>roomDirs().map(d=>d.folder)"))
        await pg.evaluate("()=>{const d=roomDirs();d[1].l.dirNo='10';d[0].l.dirNo='';changed()}")
        print('dirs after edit', await pg.evaluate("()=>roomDirs().map(d=>d.folder)"))
        # обложка: вертикальная картинка
        os.makedirs('/tmp/cv',exist_ok=True)
        os.system("convert -size 900x1400 gradient:'#294b73-#e8f1fa' -gravity center -pointsize 90 -fill white -annotate 0 'COVER' /tmp/cv/cover.png")
        await pg.set_input_files('#fCover','/tmp/cv/cover.png'); await pg.wait_for_timeout(500)
        print('cover', await pg.inner_text('#coverInfo'))
        # PDF
        async with pg.expect_download(timeout=180000) as d:
            await pg.click('#bPdf')
        dl = await d.value; await dl.save_as('/tmp/cv/out.zip')
        z = zipfile.ZipFile('/tmp/cv/out.zip'); names = z.namelist()
        print('ZIP порядок:'); [print('  ',n) for n in names[:12]]; print('  … всего', len(names))
        pdf = [n for n in names if n.endswith('.pdf')][0]; data = z.read(pdf)
        boxes = re.findall(rb'/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]', data)
        print('страниц', len(boxes), 'портрет:', sum(1 for w,h in boxes if float(h)>float(w)), 'альбом:', sum(1 for w,h in boxes if float(w)>float(h)), 'первые:', [(w.decode(),h.decode()) for w,h in boxes[:3]])
        # отчёт картинкой
        png = await pg.evaluate("""async()=>{const [w,h]=pagePx('p');const u=new Uint8Array(await new Promise(async r=>r(await svgToJpeg(reportSVG(),w,h))));let s='';for(const c of u)s+=String.fromCharCode(c);return btoa(s)}""")
        import base64; open('/tmp/cv/report.jpg','wb').write(base64.b64decode(png))
        print('errors', errs); await b.close()
asyncio.run(main())
