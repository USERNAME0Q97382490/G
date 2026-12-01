#!/usr/bin/env python3
# © 2026 David Sichynava Все права защищены.
"""Сборка 4meter.

Из src/ собирается каталог build/:
  build/4meter.html            — всё приложение одним файлом (работает офлайн, без сервера)
  build/public/                — то, что раздаёт сервер: app.html, js/core.js, js/ui.js, страница входа, assets/
  build/server, deploy, docs   — сервер без зависимостей, настройки systemd/Caddy, инструкции
  build/LICENSE*, README*, NOTICE.md, package.json

Запуск: python3 build.py            (нужен только Python 3.8+)
        python3 build.py --zip      (ещё и архивы dist/4meter-server-vX.zip и dist/4meter-src-vX.zip)
"""
import os, glob, shutil, sys, zipfile

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC, OUT = os.path.join(ROOT, 'src'), os.path.join(ROOT, 'build')
PUB = os.path.join(OUT, 'public')
VERSION = '12.14'
BANNER = f'/*! 4meter v{VERSION} · © 2026 David Sichynava Все права защищены. Проприетарное ПО, см. LICENSE */\n'
TOP_FILES = ['LICENSE', 'LICENSE.ru.md', 'LICENSE.ka.md', 'NOTICE.md', 'README.md', 'README.en.md', 'CHANGELOG.md', 'package.json']


def read(p):
    with open(p, encoding='utf-8') as f:
        return f.read()


def write(p, s):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'w', encoding='utf-8') as f:
        f.write(s)


def locales():
    """Словари из locales/*.json одним объектом LOCALES — он идёт первым в сборке интерфейса.
    Переводчику достаточно положить рядом ещё один JSON (см. docs/LOCALIZATION.md)."""
    import json
    out = {}
    for p in sorted(glob.glob(os.path.join(ROOT, 'locales', '*.json'))):
        d = json.loads(read(p))
        code = d.get('code') or os.path.splitext(os.path.basename(p))[0]
        d.pop('_', None)
        d['code'] = code
        out[code] = d
    if 'ru' not in out:
        sys.exit('нет locales/ru.json — он задаёт список исходных строк')
    return ('/* === locales/*.json === */\nconst LOCALES = '
            + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';')


def bundle(part):
    """Склеить src/<part>/*.js по порядку имён."""
    files = sorted(glob.glob(os.path.join(SRC, part, '*.js')))
    if not files:
        sys.exit(f'нет исходников в src/{part}')
    out = [f"/* === {os.path.basename(f)} === */\n" + read(f).rstrip() for f in files]
    if part == 'ui':
        out.insert(0, locales())
    return BANNER + '\n\n'.join(out) + '\n'


def build():
    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(os.path.join(PUB, 'js'))
    core, ui = bundle('core'), bundle('ui').replace('{{VERSION}}', VERSION)
    shell = read(os.path.join(SRC, 'index.html')).replace('{{VERSION}}', VERSION)

    # многофайловая сборка для сервера
    write(os.path.join(PUB, 'js', 'core.js'), core)
    write(os.path.join(PUB, 'js', 'ui.js'), ui)
    page = shell.replace('<head>', '<head><meta name="4meter-server" content="1">', 1).replace(
        '<!--SCRIPTS-->', f'<script src="js/core.js?v={VERSION}"></script>\n<script src="js/ui.js?v={VERSION}"></script>')
    write(os.path.join(PUB, 'app.html'), page)

    # однофайловая сборка (офлайн, без сервера)
    single = shell.replace('<!--SCRIPTS-->', '<script>\n' + core + '\n</script>\n<script>\n' + ui + '\n</script>')
    write(os.path.join(OUT, '4meter.html'), single)

    # статика сервера: страница входа, значки, картинки
    for f in glob.glob(os.path.join(SRC, 'web', '*')):
        if f.endswith('.html'):
            write(os.path.join(PUB, os.path.basename(f)), read(f).replace('{{VERSION}}', VERSION))
        else:
            shutil.copy(f, PUB)
    shutil.copytree(os.path.join(ROOT, 'assets'), os.path.join(PUB, 'assets'))

    # сервер, развёртывание, документация, юридические файлы
    for d in ('server', 'deploy', 'docs', 'locales'):
        if os.path.isdir(os.path.join(ROOT, d)):
            shutil.copytree(os.path.join(ROOT, d), os.path.join(OUT, d))
    for f in TOP_FILES:
        if os.path.exists(os.path.join(ROOT, f)):
            shutil.copy(os.path.join(ROOT, f), OUT)
    print(f'4meter v{VERSION}: core {len(core)//1024} КБ · ui {len(ui)//1024} КБ · одним файлом {len(single)//1024} КБ')


def zip_dir(zpath, items, base):
    os.makedirs(os.path.dirname(zpath), exist_ok=True)
    with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_DEFLATED) as z:
        for it in items:
            if os.path.isdir(it):
                for dp, dn, fn in os.walk(it):
                    dn[:] = [d for d in dn if d not in ('__pycache__', 'node_modules', '.git', 'build', 'dist')]
                    for n in fn:
                        p = os.path.join(dp, n)
                        z.write(p, os.path.relpath(p, base))
            elif os.path.exists(it):
                z.write(it, os.path.relpath(it, base))


def make_zips():
    dist = os.path.join(ROOT, 'dist')
    shutil.rmtree(dist, ignore_errors=True)
    # сервер: всё нужное для запуска (без исходников и тестов)
    server_items = [os.path.join(OUT, x) for x in ('public', 'server', 'deploy', 'docs', 'locales')] + \
                   [os.path.join(OUT, '4meter.html')] + [os.path.join(OUT, f) for f in TOP_FILES]
    zip_dir(os.path.join(dist, f'4meter-server-v{VERSION}.zip'), server_items, OUT)
    # исходники: то, что кладётся на GitHub
    src_items = [os.path.join(ROOT, x) for x in ('src', 'server', 'deploy', 'docs', 'locales', 'assets', 'tests', 'bot', 'build.py', '.gitignore')] + \
                [os.path.join(ROOT, f) for f in TOP_FILES]
    zip_dir(os.path.join(dist, f'4meter-src-v{VERSION}.zip'), src_items, ROOT)
    for z in sorted(glob.glob(os.path.join(dist, '*.zip'))):
        print(f'  {os.path.basename(z)}  {os.path.getsize(z)//1024} КБ')


if __name__ == '__main__':
    build()
    if '--zip' in sys.argv:
        make_zips()
