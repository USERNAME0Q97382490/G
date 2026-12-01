<!-- © 2026 David Sichynava Все права защищены. -->
<p align="center"><img src="assets/brand/logo.svg" alt="4meter" width="360"></p>

<p align="center"><b>Room measurement: laser-distance-meter DXF → measurement plan, wall elevations, 3D, PDF.</b><br>
English · <a href="README.md">Русский</a> · <a href="LICENSE.ka.md">ქართული (license)</a></p>

> **Proprietary software.** © 2026 David Sichynava. All rights reserved. The source is visible for reading; running, copying and modifying require a written agreement. See [LICENSE](LICENSE) · [RU](LICENSE.ru.md) · [KA](LICENSE.ka.md).

## What it does

4meter turns a DXF survey (Leica DISTO X3/X6, DST 360 and similar; 200 m² and larger) into a finished document set automatically:

- alignment, contour closing, walls and thickness, corners;
- openings (doors, windows, niches, hatches), sills, heights;
- utilities and outlets (automatic and manual, custom types), ceiling linear lights as measured strips;
- beams and podiums: automatic detection plus manual completion snapped to the source lines;
- multi-wall selection (Ctrl/Shift), shared heights and thickness, 3D views;
- export: 2D/3D DXF (including triangulated walls for Rhino and furniture CAD), SVG sheets, PDF and A3 print grouped by room, title block and studio logo.

The core (geometry, DXF parsing, model assembly) has no DOM dependency and is tested in Node. No third-party libraries.

## Quick start

Only Python 3.8+ is needed to build.

```bash
python3 build.py          # → build/4meter.html
```

Open `build/4meter.html` in a browser — it works offline and sends nothing anywhere. Click **"Учебный объект"** (demo object) for synthetic data or **"Открыть DXF"** (open DXF) for your own files. Projects save as `.json`.

## Optional login server

Node.js ≥ 22.13, built-in modules only: SQLite, scrypt passwords, sessions, CSRF, strict CSP.

```bash
python3 build.py
cd build
COOKIE_SECURE=0 DATA_DIR=./data node server/cli.mjs init     # create Admin and User
COOKIE_SECURE=0 DATA_DIR=./data node server/server.mjs       # http://127.0.0.1:8080
```

VPS install (systemd + Caddy + HTTPS): [docs/INSTALL_Contabo.md](docs/INSTALL_Contabo.md) (Russian).

## Layout

```
src/core/   DOM-free core: geometry, DXF, assembly, walls, openings, utilities, beams, 3D
src/ui/     interface: plan, elevation, 3D, picking, panels, DXF/SVG/PDF export, server client
src/web/    login page
server/     Node.js server (HTTP, auth, SQLite, CLI)
deploy/     systemd, Caddy, 4meter command, config example
tests/      core, UI (headless Chrome) and server tests
build.py    build (python3 build.py [--zip])
```

## Tests

```bash
python3 build.py
node tests/t1.js               # core on the demo object
node tests/server.test.mjs     # server over HTTP: login, roles, CSRF, database
python3 tests/t2.py            # UI (needs Python playwright and Chrome)
```

No client DXF files are included or used.

## Trademarks

Leica, DISTO, Rhino, Bazis and other names belong to their owners and are used only to describe compatibility. See [NOTICE.md](NOTICE.md).

© 2026 David Sichynava. All rights reserved.
