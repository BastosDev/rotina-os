"""Weekly analytics (Planned vs. Realized), strategic alerts, and weekly review routes."""

from __future__ import annotations

import json
from datetime import date, datetime, timedelta
from fastapi import APIRouter, Query

from ..config import PILLARS
from ..database import db_session
from ..models import WeeklyReviewUpdate

router = APIRouter(tags=["analytics"])


@router.get("/analytics/weekly")
def get_weekly_analytics(end_date: str | None = Query(default=None)) -> dict:
    """Return 7-day Planned vs. Realized series, hours per pillar, neglect alerts, and review logs."""
    end_d = date.fromisoformat(end_date) if end_date else date.today()
    start_d = end_d - timedelta(days=6)
    start_str = start_d.isoformat()
    end_str = end_d.isoformat()
    week_monday = (end_d - timedelta(days=end_d.weekday())).isoformat()

    with db_session() as conn:
        block_rows = conn.execute(
            """
            SELECT date, pillar, status, estimated_minutes
            FROM daily_blocks
            WHERE date >= ? AND date <= ? AND status != 'backlog'
            """,
            (start_str, end_str),
        ).fetchall()

        session_rows = conn.execute(
            """
            SELECT date, pillar, actual_minutes
            FROM focus_sessions
            WHERE date >= ? AND date <= ?
            """,
            (start_str, end_str),
        ).fetchall()

        habit_rows = conn.execute(
            """
            SELECT h.pillar, COUNT(*) AS hits
            FROM habit_logs l
            JOIN daily_habits h ON h.id = l.habit_id
            WHERE l.date >= ? AND l.date <= ? AND l.done = 1
            GROUP BY h.pillar
            """,
            (start_str, end_str),
        ).fetchall()
        habit_hits = {r["pillar"]: int(r["hits"]) for r in habit_rows}

        recent_reviews = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM daily_reviews ORDER BY date DESC LIMIT 10"
            ).fetchall()
        ]

        wr_row = conn.execute(
            "SELECT * FROM weekly_reviews WHERE week_start = ?", (week_monday,)
        ).fetchone()

    # Build 7-day planned vs realized series
    daily_map: dict[str, dict] = {}
    weekday_short = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"]
    for i in range(7):
        d = start_d + timedelta(days=i)
        d_str = d.isoformat()
        daily_map[d_str] = {
            "date": d_str,
            "label": f"{weekday_short[d.weekday()]} {d.strftime('%d/%m')}",
            "planned_minutes": 0,
            "realized_minutes": 0,
            "completed_blocks": 0,
            "total_blocks": 0,
        }

    pillar_stats: dict[str, dict] = {
        pid: {
            "id": pid,
            "label": meta["label"],
            "color": meta["color"],
            "planned_minutes": 0,
            "focused_minutes": 0,
            "completed_blocks": 0,
            "total_blocks": 0,
            "habit_hits": habit_hits.get(pid, 0),
        }
        for pid, meta in PILLARS.items()
    }

    for b in block_rows:
        d_str = b["date"]
        pid = b["pillar"] if b["pillar"] in pillar_stats else "pos_grad"
        mins = int(b["estimated_minutes"])
        if d_str in daily_map:
            daily_map[d_str]["planned_minutes"] += mins
            daily_map[d_str]["total_blocks"] += 1
            if b["status"] == "done":
                daily_map[d_str]["completed_blocks"] += 1
        pillar_stats[pid]["planned_minutes"] += mins
        pillar_stats[pid]["total_blocks"] += 1
        if b["status"] == "done":
            pillar_stats[pid]["completed_blocks"] += 1

    # Realized minutes combine focus_sessions + done blocks without timer sessions
    session_dates_with_block: set[tuple[str, str]] = set()
    for s in session_rows:
        d_str = s["date"]
        pid = s["pillar"] if s["pillar"] in pillar_stats else "pos_grad"
        mins = int(s["actual_minutes"])
        if d_str in daily_map:
            daily_map[d_str]["realized_minutes"] += mins
        pillar_stats[pid]["focused_minutes"] += mins
        session_dates_with_block.add((d_str, pid))

    # Strategic Neglect Alerts (ADHD anti-abandonment guardrail)
    alerts: list[dict] = []
    watched = [
        ("pos_grad", "Plano Pós-Grad (Física / IC / Pesquisa)"),
        ("idiomas", "Idiomas (Inglês C1 / Japonês)"),
        ("saude_treino", "Saúde & Treino"),
        ("estagio_dados", "Estágio & Dados"),
    ]
    for pid, label in watched:
        ps = pillar_stats[pid]
        if ps["focused_minutes"] == 0 and ps["completed_blocks"] == 0 and ps["habit_hits"] == 0:
            alerts.append(
                {
                    "pillar": pid,
                    "label": label,
                    "severity": "warning",
                    "message": f"{label} ficou sem sessões de foco ou conclusões nos últimos 7 dias. Que tal agendar 1 bloco curto de 15–30 min?",
                }
            )

    if wr_row:
        weekly_review = {
            "week_start": wr_row["week_start"],
            "priorities": json.loads(wr_row["priorities_json"] or "[]"),
            "notes": wr_row["notes"],
            "updated_at": wr_row["updated_at"],
        }
    else:
        weekly_review = {
            "week_start": week_monday,
            "priorities": ["", "", ""],
            "notes": "",
            "updated_at": None,
        }

    total_planned = sum(d["planned_minutes"] for d in daily_map.values())
    total_focused = sum(d["realized_minutes"] for d in daily_map.values())
    total_done_blocks = sum(d["completed_blocks"] for d in daily_map.values())
    total_blocks = sum(d["total_blocks"] for d in daily_map.values())

    return {
        "range": {"start": start_str, "end": end_str},
        "summary": {
            "total_planned_minutes": total_planned,
            "total_focused_minutes": total_focused,
            "total_blocks": total_blocks,
            "completed_blocks": total_done_blocks,
            "completion_rate": round((total_done_blocks / total_blocks) * 100, 1) if total_blocks > 0 else 0.0,
        },
        "daily_series": list(daily_map.values()),
        "pillar_breakdown": list(pillar_stats.values()),
        "alerts": alerts,
        "recent_daily_reviews": recent_reviews,
        "weekly_review": weekly_review,
    }


@router.put("/analytics/weekly-review")
def save_weekly_review(payload: WeeklyReviewUpdate) -> dict:
    """Save the Top 3 weekly priorities and Sunday reflection notes."""
    now = datetime.now().isoformat(timespec="seconds")
    priorities_clean = [p.strip() for p in payload.priorities[:3]]
    while len(priorities_clean) < 3:
        priorities_clean.append("")

    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO weekly_reviews (week_start, priorities_json, notes, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(week_start) DO UPDATE SET
                priorities_json = excluded.priorities_json,
                notes = excluded.notes,
                updated_at = excluded.updated_at
            """,
            (payload.week_start, json.dumps(priorities_clean, ensure_ascii=False), payload.notes.strip(), now),
        )
    return {
        "week_start": payload.week_start,
        "priorities": priorities_clean,
        "notes": payload.notes.strip(),
        "updated_at": now,
    }
