# © 2026 David Sichynava Все права защищены.
# интеграция с телеграм-ботом: бот ставит задание, открытое приложение его обрабатывает,
# бот забирает готовый DXF, видит историю и отчёт
import os, re, json, time, shutil, socket, tempfile, subprocess, asyncio, urllib.request, urllib.error
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILD = os.path.join(ROOT, 'build')
from playwright.async_api import async_playwright

def free_port():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); p = s.getsockname()[1]; s.close(); return p

DATA = tempfile.mkdtemp(prefix='4meter-bot-')
PORT = free_port(); BASE = f'http://127.0.0.1:{PORT}'
ADMIN = 'Adm1n-Strong-Pass-42'; USER = 'Us3r-Strong-Pass-42'
ENV = {**os.environ, 'DATA_DIR': DATA, 'PORT': str(PORT), 'COOKIE_SECURE': '0', 'NODE_NO_WARNINGS': '1'}

def cli(*args, **env):
    return subprocess.run(['node', os.path.join(BUILD, 'server/cli.mjs'), *args], env={**ENV, **env},
                          capture_output=True, text=True, check=True).stdout

def bot(method, path, body=None):
    req = urllib.request.Request(BASE + path, method=method,
        headers={'Authorization': 'Bearer ' + TOKEN, **({'Content-Type': 'application/json'} if body is not None else {})},
        data=None if body is None else json.dumps(body).encode())
    try:
        with urllib.request.urlopen(req) as r: return r.status, r.read(), dict(r.headers)
    except urllib.error.HTTPError as e: return e.code, e.read(), dict(e.headers)

cli('init', ADMIN_PASSWORD=ADMIN, USER_PASSWORD=USER)
TOKEN = re.search(r'\n\s{2}([A-Za-z0-9_.-]{20,})', cli('bot-token', 'planner_bot')).group(1)
srv = subprocess.Popen(['node', os.path.join(BUILD, 'server/server.mjs')], env=ENV,
                       stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
for _ in range(60):
    try:
        urllib.request.urlopen(BASE + '/login', timeout=1); break
    except Exception: time.sleep(0.2)

async def main():
    dxf = open(os.path.join(ROOT, 'tests', 'fixtures', 'arc_room.dxf'), encoding='utf8').read()
    st, body, _ = bot('POST', '/api/bot/jobs',
                      {'name': 'arc_room.dxf', 'dxf': dxf, 'fmt': 'dxf2d', 'chat': '777', 'who': 'david'})
    assert st == 201, (st, body[:200])
    job = json.loads(body)['id']
    print('задание', job, 'поставлено ботом')
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=__import__('os').environ.get('CHROME_PATH', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1500, 'height': 900})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(BASE + '/login')
        await pg.fill('#login', 'User'); await pg.fill('#password', USER); await pg.click('button[type=submit]')
        await pg.wait_for_url(re.compile(r'/(app)?$'), timeout=15000)
        await pg.wait_for_timeout(1200)
        assert await pg.locator('#botOn').count() == 1, 'в приложении нет раздела телеграм-бота'
        # раздел бота — в боковой панели; на узком окне она скрыта, поэтому включаем напрямую
        await pg.evaluate("()=>{const d=document.querySelector('#botOn').closest('details'); if(d) d.open=true; botStart(true); $('botOn').checked=true}")
        for _ in range(60):
            st2, b2, _ = bot('GET', f'/api/bot/jobs/{job}')
            if json.loads(b2).get('state') in ('done', 'error'): break
            await pg.wait_for_timeout(1000)
        info = json.loads(bot('GET', f'/api/bot/jobs/{job}')[1])
        print('состояние:', info['state'], 'ошибка:', info.get('err'), 'сводка:', info.get('summary'))
        assert not errs, errs
        assert info['state'] == 'done', info
        assert info['summary']['walls'] == 21 and info['summary']['arcs'] == 1, info['summary']
        st3, res, h = bot('GET', f'/api/bot/jobs/{job}/result')
        assert st3 == 200 and b'ENTITIES' in res and b'AC1015' in res, (st3, res[:120])
        txt_dxf = res.decode('latin1')
        assert 'R1400' in txt_dxf, 'в DXF от бота нет подписи дуги'
        assert len(res) > 20000, len(res)
        assert 'attachment' in h.get('Content-Disposition', ''), h
        print('бот забрал файл:', len(res) // 1024, 'КБ')
        hist = json.loads(bot('GET', '/api/bot/jobs?limit=5')[1])['jobs']
        assert hist and hist[0]['id'] == job and hist[0]['state'] == 'done', hist
        rep = json.loads(bot('GET', '/api/bot/report')[1])
        assert rep['total'] == 1 and rep['by']['done']['n'] == 1, rep
        log = json.loads(bot('GET', f'/api/bot/jobs/{job}/log')[1])['log']
        assert [x['ev'] for x in log][:3] == ['принято', 'в работе', 'готово'], log
        await pg.evaluate("()=>botHistory()"); await pg.wait_for_timeout(900)
        txt = await pg.eval_on_selector('#botHist', 'el => el.textContent')
        assert 'arc_room.dxf' in txt and 'готово' in txt, txt[:200]
        await pg.screenshot(path=os.path.join(ROOT, 'bot_panel.png'))
        await b.close()
    print('t46: всё верно')

try:
    asyncio.run(main())
finally:
    srv.terminate()
    try: srv.wait(5)
    except Exception: srv.kill()
    shutil.rmtree(DATA, ignore_errors=True)
