"""Pomodoro timer & focus session logging routes."""

from __future__ import annotations

from datetime import date, datetime, timedelta
from fastapi import APIRouter, HTTPException, Query

from ..config import PILLARS
from ..database import db_session
from ..models import FocusSessionCreate

router = APIRouter(tags=["timer"])


@router.post("/timer/sessions")
def log_focus_session(payload: FocusSessionCreate) -> dict:
    """Persist a completed or stopped focus session to SQLite."""
    if payload.pillar not in PILLARS:
        raise HTTPException(status_code=400, detail="Pilar inválido.")
    now = datetime.now().isoformat(timespec="seconds")

    with db_session() as conn:
        block_id = payload.block_id
        if block_id is not None:
            exists = conn.execute("SELECT id FROM daily_blocks WHERE id = ?", (block_id,)).fetchone()
            if not exists:
                block_id = None
        cur = conn.execute(
            """
            INSERT INTO focus_sessions (
                block_id, date, pillar, planned_minutes, actual_minutes, mode, notes, ended_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                block_id,
                payload.date,
                payload.pillar,
                payload.planned_minutes,
                payload.actual_minutes,
                payload.mode,
                payload.notes.strip(),
                now,
            ),
        )
        row = conn.execute("SELECT * FROM focus_sessions WHERE id = ?", (cur.lastrowid,)).fetchone()
    return dict(row)


@router.get("/timer/sessions")
def list_focus_sessions(days: int = Query(default=7, ge=1, le=90)) -> dict:
    """List recent focus sessions."""
    since = (date.today() - timedelta(days=days - 1)).isoformat()
    with db_session() as conn:
        rows = conn.execute(
            "SELECT * FROM focus_sessions WHERE date >= ? ORDER BY id DESC LIMIT 100",
            (since,),
        ).fetchall()
    sessions = [dict(r) for r in rows]
    return {
        "days": days,
        "total_minutes": sum(s["actual_minutes"] for s in sessions),
        "sessions": sessions,
    }
