# © 2026 David Sichynava Все права защищены.
"""Клиент 4meter для planner_bot.

Бот кладёт файл замера в очередь 4meter, приложение замерщика его обрабатывает
и возвращает готовый файл. Здесь только HTTP-клиент: ни одного нового пакета,
aiohttp уже есть в зависимостях planner_bot.

Настройки через переменные окружения (.env бота):
    FOURMETER_URL=https://plan.example.com
    FOURMETER_TOKEN=<выдаётся командой: node server/cli.mjs bot-token planner_bot>

Формат результата (fmt):
    json   — модель и сводка (помещения, стены, проёмы, коммуникации, предупреждения)
    dxf2d  — обмерочный план DXF
    dxf3d  — 3D DXF
    obj    — 3D OBJ с материалами
    svg    — листы A3 одним файлом
    pdf    — альбом PDF
    zip    — полный комплект (листы, DXF, отчёт)
"""

from __future__ import annotations

import asyncio
import base64
import os
from dataclasses import dataclass
from typing import Any, Literal

import aiohttp

Fmt = Literal["json", "dxf2d", "dxf3d", "obj", "svg", "pdf", "zip"]
FORMATS: tuple[str, ...] = ("json", "dxf2d", "dxf3d", "obj", "svg", "pdf", "zip")
EXT = {"json": "json", "dxf2d": "dxf", "dxf3d": "dxf", "obj": "obj", "svg": "svg", "pdf": "pdf", "zip": "zip"}
STATE_RU = {
    "queued": "в очереди",
    "running": "в работе",
    "done": "готово",
    "error": "ошибка",
    "canceled": "отменено",
}


class FourMeterError(RuntimeError):
    """Ошибка 4meter: сервер ответил не так, как ожидалось."""


@dataclass(slots=True)
class Job:
    id: str
    name: str
    fmt: str
    state: str
    ready: bool = False
    err: str | None = None
    ms: int | None = None
    summary: dict[str, Any] | None = None
    raw: dict[str, Any] | None = None

    @property
    def state_ru(self) -> str:
        return STATE_RU.get(self.state, self.state)


class FourMeter:
    """Асинхронный клиент. Один экземпляр на всё время работы бота."""

    def __init__(self, url: str | None = None, token: str | None = None, timeout: int = 60) -> None:
        self.url = (url or os.environ.get("FOURMETER_URL", "")).rstrip("/")
        self.token = token or os.environ.get("FOURMETER_TOKEN", "")
        if not self.url or not self.token:
            raise FourMeterError("не заданы FOURMETER_URL и FOURMETER_TOKEN")
        self._timeout = aiohttp.ClientTimeout(total=timeout)
        self._session: aiohttp.ClientSession | None = None

    async def __aenter__(self) -> "FourMeter":
        await self._ensure()
        return self

    async def __aexit__(self, *_exc: object) -> None:
        await self.close()

    async def _ensure(self) -> aiohttp.ClientSession:
        if self._session is None or self._session.closed:
            self._session = aiohttp.ClientSession(
                timeout=self._timeout,
                headers={"Authorization": f"Bearer {self.token}"},
                raise_for_status=False,
            )
        return self._session

    async def close(self) -> None:
        if self._session and not self._session.closed:
            await self._session.close()

    async def _json(self, method: str, path: str, payload: dict[str, Any] | None = None) -> dict[str, Any]:
        s = await self._ensure()
        async with s.request(method, f"{self.url}{path}", json=payload) as r:
            text = await r.text()
            try:
                data: Any = await r.json(content_type=None)
            except Exception:  # noqa: BLE001 — сервер ответил не JSON
                data = None
            if r.status >= 400 or not isinstance(data, dict):
                msg = data.get("error") if isinstance(data, dict) else text[:200]
                raise FourMeterError(f"{r.status}: {msg}")
            return data

    # ---------------------------------------------------------------- проверка связи
    async def ping(self) -> dict[str, Any]:
        return await self._json("GET", "/api/bot/ping")

    # ---------------------------------------------------------------- постановка задания
    async def submit(
        self,
        dxf: bytes | str,
        name: str = "zamer.dxf",
        fmt: Fmt = "json",
        *,
        chat: int | str | None = None,
        who: str | None = None,
        after_sec: int | None = None,
        at_unix: int | None = None,
        opts: dict[str, Any] | None = None,
    ) -> Job:
        """Поставить файл замера в очередь. after_sec / at_unix — обработать по таймеру."""
        if fmt not in FORMATS:
            raise FourMeterError(f"неизвестный формат: {fmt}")
        body: dict[str, Any] = {"name": name, "fmt": fmt, "opts": opts or {}}
        if isinstance(dxf, bytes):
            body["dxf"] = base64.b64encode(dxf).decode("ascii")
            body["base64"] = True
        else:
            body["dxf"] = dxf
        if chat is not None:
            body["chat"] = str(chat)
        if who:
            body["who"] = who
        if at_unix:
            body["at"] = int(at_unix)
        elif after_sec:
            body["after"] = int(after_sec)
        d = await self._json("POST", "/api/bot/jobs", body)
        return Job(id=d["id"], name=d.get("name", name), fmt=d.get("fmt", fmt), state=d.get("state", "queued"), raw=d)

    # ---------------------------------------------------------------- состояние и результат
    async def status(self, job_id: str) -> Job:
        d = await self._json("GET", f"/api/bot/jobs/{job_id}")
        return Job(
            id=d["id"], name=d.get("name", ""), fmt=d.get("fmt", ""), state=d.get("state", ""),
            ready=bool(d.get("ready")), err=d.get("err"), ms=d.get("ms"), summary=d.get("summary"), raw=d,
        )

    async def result(self, job_id: str) -> tuple[bytes, str]:
        """Готовый файл и его имя. Если ещё не готово — FourMeterError."""
        s = await self._ensure()
        async with s.get(f"{self.url}/api/bot/jobs/{job_id}/result") as r:
            if r.status == 202:
                d = await r.json(content_type=None)
                raise FourMeterError(f"ещё не готово: {STATE_RU.get(d.get('state', ''), d.get('state', ''))}")
            if r.status >= 400:
                raise FourMeterError(f"{r.status}: {(await r.text())[:200]}")
            disp = r.headers.get("Content-Disposition", "")
            name = ""
            if "filename=" in disp:
                from urllib.parse import unquote
                name = unquote(disp.split("filename=", 1)[1].strip('"'))
            return await r.read(), name or f"{job_id}.{EXT.get('json', 'bin')}"

    async def wait(self, job_id: str, *, timeout: int = 900, every: float = 5.0) -> tuple[bytes, str]:
        """Дождаться результата. Пока приложение закрыто, задание честно ждёт в очереди."""
        waited = 0.0
        while waited < timeout:
            j = await self.status(job_id)
            if j.state == "done":
                return await self.result(job_id)
            if j.state in ("error", "canceled"):
                raise FourMeterError(j.err or f"задание {j.state_ru}")
            await asyncio.sleep(every)
            waited += every
        raise FourMeterError(f"не дождались за {timeout} с — задание осталось в очереди")

    async def process(self, dxf: bytes | str, name: str = "zamer.dxf", fmt: Fmt = "json", **kw: Any) -> tuple[bytes, str]:
        """Поставить и дождаться — для коротких сценариев в чате."""
        timeout = int(kw.pop("timeout", 900))
        job = await self.submit(dxf, name=name, fmt=fmt, **kw)
        return await self.wait(job.id, timeout=timeout)

    async def cancel(self, job_id: str) -> Job:
        d = await self._json("DELETE", f"/api/bot/jobs/{job_id}")
        return Job(id=d["id"], name="", fmt="", state=d.get("state", "canceled"), raw=d)

    # ---------------------------------------------------------------- история и отчёты
    async def history(self, limit: int = 20, state: str | None = None) -> list[dict[str, Any]]:
        q = f"/api/bot/jobs?limit={int(limit)}" + (f"&state={state}" if state else "")
        return (await self._json("GET", q)).get("jobs", [])

    async def mark_sent(self, job_id: str) -> None:
        """Отметить, что файл уже ушёл в чат — чтобы планировщик не отправил его снова."""
        await self._json("POST", f"/api/bot/jobs/{job_id}/sent")

    async def log(self, job_id: str) -> list[dict[str, Any]]:
        return (await self._json("GET", f"/api/bot/jobs/{job_id}/log")).get("log", [])

    async def report(self, days: int = 7) -> dict[str, Any]:
        import time
        now = int(time.time())
        return await self._json("GET", f"/api/bot/report?from={now - days * 86400}&to={now}")


# ---------------------------------------------------------------- текст для чата
def summary_text(j: Job) -> str:
    s = j.summary or {}
    if not s:
        return f"Задание {j.id}: {j.state_ru}"
    lines = [
        f"Файл: {j.name}",
        f"Помещений: {s.get('rooms', '—')} · стен: {s.get('walls', '—')} · проёмов: {s.get('openings', '—')} · коммуникаций: {s.get('comms', '—')}",
    ]
    if s.get("arcs"):
        lines.append(f"Полукруглых стен: {s['arcs']}")
    if s.get("ceil"):
        lines.append(f"Высота потолка: {s['ceil']} мм")
    if s.get("names"):
        lines.append("Помещения: " + ", ".join(s["names"]))
    for w in (s.get("warnings") or [])[:5]:
        lines.append("⚠ " + w)
    if j.ms:
        lines.append(f"Обработано за {j.ms / 1000:.1f} с")
    return "\n".join(lines)


def report_text(rep: dict[str, Any]) -> str:
    by = rep.get("by", {})
    done = by.get("done", {}).get("n", 0)
    err = by.get("error", {}).get("n", 0)
    queued = by.get("queued", {}).get("n", 0)
    mb = lambda v: f"{(v or 0) / 1048576:.1f} МБ"  # noqa: E731
    lines = [
        f"Заданий: {rep.get('total', 0)} · готово: {done} · с ошибкой: {err} · в очереди: {queued}",
        f"Принято: {mb(rep.get('bytes_in'))} · отдано: {mb(rep.get('bytes_out'))}",
    ]
    if rep.get("avg_ms"):
        lines.append(f"Среднее время обработки: {rep['avg_ms'] / 1000:.1f} с, самое долгое: {(rep.get('max_ms') or 0) / 1000:.1f} с")
    if rep.get("formats"):
        lines.append("Форматы: " + ", ".join(f"{f['fmt']} — {f['n']}" for f in rep["formats"]))
    for e in (rep.get("errors") or [])[:5]:
        lines.append(f"⚠ {e['n']}× {e['err']}")
    if rep.get("days"):
        lines.append("По дням: " + ", ".join(f"{d['day']}: {d['n']}" for d in rep["days"]))
    return "\n".join(lines)
