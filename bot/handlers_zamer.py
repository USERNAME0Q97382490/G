# © 2026 David Sichynava Все права защищены.
"""Обработчики planner_bot для работы с 4meter.

Куда положить: src/planner_bot/handlers/zamer.py, рядом — fourmeter.py
в src/planner_bot/integrations/fourmeter.py (или куда удобнее, поправив импорт).
Подключение в main.py рядом с остальными роутерами:

    from planner_bot.handlers import zamer
    dp.include_router(zamer.router)

Доступ остаётся как во всём боте — через middleware owner_only, своего
разрешения этот роутер не добавляет.
"""

from __future__ import annotations

import time
from typing import Any

from aiogram import F, Router
from aiogram.filters import Command
from aiogram.types import BufferedInputFile, CallbackQuery, InlineKeyboardButton, InlineKeyboardMarkup, Message

from planner_bot.integrations.fourmeter import (
    FORMATS,
    FourMeter,
    FourMeterError,
    STATE_RU,
    report_text,
    summary_text,
)

router = Router()

TITLES = {
    "json": "Сводка и модель",
    "dxf2d": "Обмерочный план DXF",
    "dxf3d": "3D DXF",
    "obj": "3D OBJ",
    "svg": "Листы A3 (SVG)",
    "pdf": "Альбом PDF",
    "zip": "Полный комплект",
}
PENDING: dict[int, dict[str, Any]] = {}      # ожидающие выбора формата: чат → файл замера


def formats_kb(timer: bool = False) -> InlineKeyboardMarkup:
    rows, row = [], []
    for f in FORMATS:
        row.append(InlineKeyboardButton(text=TITLES[f], callback_data=f"zm:{'t' if timer else 'n'}:{f}"))
        if len(row) == 2:
            rows.append(row); row = []
    if row:
        rows.append(row)
    rows.append([InlineKeyboardButton(text="Ночью, в 03:00" if not timer else "Сейчас", callback_data=f"zm:{'n' if timer else 't'}:ask")])
    return InlineKeyboardMarkup(inline_keyboard=rows)


@router.message(F.document.file_name.lower().endswith(".dxf"))
async def got_dxf(message: Message, fourmeter: FourMeter) -> None:
    """Замер прислали файлом — спрашиваем, что из него собрать."""
    doc = message.document
    buf = await message.bot.download(doc)
    PENDING[message.chat.id] = {"name": doc.file_name, "data": buf.read(), "at": time.time()}
    await message.answer(
        f"Замер «{doc.file_name}» получен, {doc.file_size // 1024} КБ.\nЧто собрать?",
        reply_markup=formats_kb(),
    )


@router.callback_query(F.data.startswith("zm:"))
async def pick_format(call: CallbackQuery, fourmeter: FourMeter) -> None:
    _, mode, fmt = call.data.split(":", 2)
    pend = PENDING.get(call.message.chat.id)
    if not pend:
        await call.answer("Файл замера не найден — пришлите DXF заново.", show_alert=True)
        return
    if fmt == "ask":
        await call.message.edit_reply_markup(reply_markup=formats_kb(timer=(mode == "t")))
        await call.answer("Ночью — обработка в 03:00" if mode == "t" else "Обработаем сразу")
        return
    await call.answer()
    timer = mode == "t"
    kw: dict[str, Any] = {"chat": call.message.chat.id, "who": call.from_user.username or str(call.from_user.id)}
    if timer:
        now = time.localtime()
        at = time.mktime((now.tm_year, now.tm_mon, now.tm_mday + (1 if now.tm_hour >= 3 else 0), 3, 0, 0, 0, 0, -1))
        kw["at_unix"] = int(at)
    try:
        job = await fourmeter.submit(pend["data"], name=pend["name"], fmt=fmt, **kw)
    except FourMeterError as e:
        await call.message.answer(f"4meter не принял замер: {e}")
        return
    if timer:
        await call.message.answer(
            f"Задание {job.id} поставлено на 03:00 ({TITLES[fmt]}). Готовый файл пришлю сам."
        )
        return
    await call.message.answer(f"Задание {job.id} в очереди ({TITLES[fmt]}). Жду результат…")
    try:
        data, name = await fourmeter.wait(job.id, timeout=1800)
    except FourMeterError as e:
        await call.message.answer(f"Задание {job.id}: {e}")
        return
    st = await fourmeter.status(job.id)
    await call.message.answer_document(BufferedInputFile(data, filename=name), caption=summary_text(st))
    PENDING.pop(call.message.chat.id, None)


@router.message(Command("zamer_status"))
async def job_status(message: Message, fourmeter: FourMeter) -> None:
    parts = (message.text or "").split()
    if len(parts) < 2:
        await message.answer("Укажите задание: /zamer_status <id>")
        return
    try:
        j = await fourmeter.status(parts[1])
    except FourMeterError as e:
        await message.answer(str(e))
        return
    if j.state != "done":
        await message.answer(f"Задание {j.id}: {j.state_ru}{f' — {j.err}' if j.err else ''}")
        return
    data, name = await fourmeter.result(j.id)
    await message.answer_document(BufferedInputFile(data, filename=name), caption=summary_text(j))


@router.message(Command("zamer_history"))
async def history(message: Message, fourmeter: FourMeter) -> None:
    try:
        rows = await fourmeter.history(limit=15)
    except FourMeterError as e:
        await message.answer(str(e))
        return
    if not rows:
        await message.answer("Заданий ещё не было.")
        return
    lines = ["История работы с файлами:"]
    for j in rows:
        when = time.strftime("%d.%m %H:%M", time.localtime(j["created"] / 1000))
        took = f" · {j['ms'] / 1000:.1f} с" if j.get("ms") else ""
        lines.append(f"{when} · {j['name']} · {j['fmt']} · {STATE_RU.get(j['state'], j['state'])}{took} · {j['id']}")
    await message.answer("\n".join(lines))


@router.message(Command("zamer_report"))
async def report(message: Message, fourmeter: FourMeter) -> None:
    parts = (message.text or "").split()
    days = int(parts[1]) if len(parts) > 1 and parts[1].isdigit() else 7
    try:
        rep = await fourmeter.report(days=days)
    except FourMeterError as e:
        await message.answer(str(e))
        return
    await message.answer(f"4meter за {days} дн.\n" + report_text(rep))


@router.message(Command("zamer_ping"))
async def ping(message: Message, fourmeter: FourMeter) -> None:
    try:
        p = await fourmeter.ping()
    except FourMeterError as e:
        await message.answer(f"4meter недоступен: {e}")
        return
    await message.answer(f"4meter {p.get('version', '')} на связи. В очереди: {p.get('queued', 0)}, в работе: {p.get('running', 0)}.")


async def deliver_ready(bot: Any, fourmeter: FourMeter) -> int:
    """Задача планировщика: разослать готовые файлы по чатам, которые их заказали.

    Подключение в scheduler/jobs.py — например, каждые пять минут:
        scheduler.add_job(deliver_ready, "interval", minutes=5, args=[bot, fourmeter], id="zamer_deliver")
    """
    sent = 0
    for j in await fourmeter.history(limit=50, state="done"):
        if not j.get("chat") or j.get("sent"):
            continue
        try:
            data, name = await fourmeter.result(j["id"])
            st = await fourmeter.status(j["id"])
            await bot.send_document(int(j["chat"]), BufferedInputFile(data, filename=name), caption=summary_text(st))
            await fourmeter.mark_sent(j["id"])
            sent += 1
        except (FourMeterError, ValueError):
            continue
    return sent
