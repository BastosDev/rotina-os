"""Today planner, Week planner, micro-steps, daily habits, carryover & Close Day routes."""

from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Any

from fastapi import APIRouter, HTTPException, Query

from ..config import OPERATION_MODES, PILLARS, get_md_root
from ..database import db_session, ensure_initial_week_seeded, seed_day_blocks, seed_week_blocks
from ..markdown_engine import MarkdownConflictError, toggle_checkbox
from ..models import (
    BlockCreate,
    BlockMaterialLink,
    BlockUpdate,
    CarryoverResolveRequest,
    CloseDayRequest,
    HabitCreate,
    HabitToggleRequest,
    MicrostepCreate,
    MicrostepUpdate,
    SeedWeekRequest,
)
from .materials import serialize_material

router = APIRouter(tags=["today_and_week"])


def _get_settings_row(conn) -> dict[str, Any]:
    row = conn.execute("SELECT * FROM app_settings WHERE id = 1").fetchone()
    return dict(row) if row else {
        "operation_mode": "normal",
        "daily_deep_limit_minutes": 210,
        "pomodoro_work_minutes": 25,
        "pomodoro_break_minutes": 5,
    }


def _fetch_blocks_with_microsteps(conn, where_sql: str, params: tuple) -> list[dict[str, Any]]:
    rows = conn.execute(
        f"SELECT * FROM daily_blocks WHERE {where_sql} ORDER BY date ASC, position ASC, id ASC",
        params,
    ).fetchall()
    blocks = [dict(r) for r in rows]
    if not blocks:
        return []

    block_ids = [b["id"] for b in blocks]
    placeholders = ",".join("?" for _ in block_ids)
    step_rows = conn.execute(
        f"SELECT * FROM block_microsteps WHERE block_id IN ({placeholders}) ORDER BY position ASC, id ASC",
        tuple(block_ids),
    ).fetchall()
    steps_by_block: dict[int, list[dict[str, Any]]] = {bid: [] for bid in block_ids}
    for s in step_rows:
        sd = dict(s)
        sd["done"] = bool(sd["done"])
        steps_by_block[sd["block_id"]].append(sd)

    mat_rows = conn.execute(
        f"""
        SELECT bm.block_id, m.*
        FROM block_materials bm
        JOIN study_materials m ON m.id = bm.material_id
        WHERE bm.block_id IN ({placeholders})
        ORDER BY bm.position ASC, m.id ASC
        """,
        tuple(block_ids),
    ).fetchall()
    mats_by_block: dict[int, list[dict[str, Any]]] = {bid: [] for bid in block_ids}
    for mr in mat_rows:
        md = serialize_material(mr)
        bid = md.pop("block_id")
        mats_by_block[bid].append(md)

    for b in blocks:
        b["is_essential"] = bool(b["is_essential"])
        b["is_deep_study"] = bool(b["is_deep_study"])
        b["execution_hint"] = b.get("execution_hint") or ""
        b["microsteps"] = steps_by_block.get(b["id"], [])
        b["materials"] = mats_by_block.get(b["id"], [])
    return blocks


def _compute_load_metrics(blocks: list[dict[str, Any]], limit_minutes: int) -> dict[str, Any]:
    active_blocks = [b for b in blocks if b["status"] != "backlog"]
    planned_deep = sum(b["estimated_minutes"] for b in active_blocks if b["is_deep_study"])
    planned_total = sum(b["estimated_minutes"] for b in active_blocks)
    completed_blocks = sum(1 for b in active_blocks if b["status"] == "done")
    load_pct = round((planned_deep / limit_minutes) * 100, 1) if limit_minutes > 0 else 0.0
    if load_pct > 100:
        load_state = "overloaded"
    elif load_pct > 85:
        load_state = "warning"
    else:
        load_state = "ok"
    return {
        "planned_deep_minutes": planned_deep,
        "planned_total_minutes": planned_total,
        "limit_minutes": limit_minutes,
        "load_pct": load_pct,
        "load_state": load_state,
        "total_blocks": len(active_blocks),
        "completed_blocks": completed_blocks,
    }


@router.get("/today")
def get_today(date_str: str = Query(alias="date", default_factory=lambda: date.today().isoformat())) -> dict:
    """Return full Today payload: blocks, habits, load meter, guilt-free carryover, and deadlines."""
    with db_session() as conn:
        ensure_initial_week_seeded(conn, date_str)
        settings = _get_settings_row(conn)
        limit_minutes = settings["daily_deep_limit_minutes"]

        blocks = _fetch_blocks_with_microsteps(conn, "date = ? AND status != 'backlog'", (date_str,))
        load = _compute_load_metrics(blocks, limit_minutes)

        # Daily habits with today's status
        habits_rows = conn.execute(
            "SELECT * FROM daily_habits WHERE active = 1 ORDER BY position ASC, id ASC"
        ).fetchall()
        logs_rows = conn.execute(
            "SELECT habit_id, done FROM habit_logs WHERE date = ?", (date_str,)
        ).fetchall()
        logs_map = {r["habit_id"]: bool(r["done"]) for r in logs_rows}
        habits = [
            {
                "id": h["id"],
                "title": h["title"],
                "pillar": h["pillar"],
                "estimated_minutes": h["estimated_minutes"],
                "done": logs_map.get(h["id"], False),
            }
            for h in habits_rows
        ]

        # Focused minutes today
        focused_row = conn.execute(
            "SELECT COALESCE(SUM(actual_minutes), 0) AS total FROM focus_sessions WHERE date = ?",
            (date_str,),
        ).fetchone()
        focused_today = int(focused_row["total"]) if focused_row else 0

        # Guilt-free carryover: unfinished blocks from previous 14 days
        ref_d = date.fromisoformat(date_str)
        window_start = (ref_d - timedelta(days=14)).isoformat()
        carryover = _fetch_blocks_with_microsteps(
            conn,
            "date < ? AND date >= ? AND status = 'todo'",
            (date_str, window_start),
        )

        # Backlog items
        backlog = _fetch_blocks_with_microsteps(conn, "status = 'backlog'", ())

        # Critical upcoming deadlines
        milestones = [
            dict(r)
            for r in conn.execute(
                """
                SELECT * FROM grad_milestones
                WHERE status != 'done' AND due_date IS NOT NULL
                ORDER BY due_date ASC LIMIT 4
                """
            ).fetchall()
        ]

        review_row = conn.execute("SELECT * FROM daily_reviews WHERE date = ?", (date_str,)).fetchone()

    return {
        "date": date_str,
        "settings": settings,
        "operation_modes": list(OPERATION_MODES.values()),
        "pillars": PILLARS,
        "blocks": blocks,
        "habits": habits,
        "load": load,
        "focused_minutes": focused_today,
        "carryover_items": carryover,
        "backlog_items": backlog,
        "deadlines": milestones,
        "daily_review": dict(review_row) if review_row else None,
    }


@router.get("/week")
def get_week(start: str | None = Query(default=None)) -> dict:
    """Return 7-day Monday-Sunday view with load indicator per day."""
    ref = date.fromisoformat(start) if start else date.today()
    monday = ref - timedelta(days=ref.weekday())
    sunday = monday + timedelta(days=6)
    monday_str = monday.isoformat()
    sunday_str = sunday.isoformat()

    with db_session() as conn:
        ensure_initial_week_seeded(conn, ref.isoformat())
        settings = _get_settings_row(conn)
        limit_minutes = settings["daily_deep_limit_minutes"]
        all_blocks = _fetch_blocks_with_microsteps(
            conn,
            "date >= ? AND date <= ? AND status != 'backlog'",
            (monday_str, sunday_str),
        )

    by_day: dict[str, list[dict[str, Any]]] = {
        (monday + timedelta(days=i)).isoformat(): [] for i in range(7)
    }
    for b in all_blocks:
        if b["date"] in by_day:
            by_day[b["date"]].append(b)

    weekday_names = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"]
    days = []
    for i in range(7):
        d = monday + timedelta(days=i)
        d_str = d.isoformat()
        day_blocks = by_day[d_str]
        days.append(
            {
                "date": d_str,
                "weekday_index": i,
                "weekday_name": weekday_names[i],
                "blocks": day_blocks,
                "load": _compute_load_metrics(day_blocks, limit_minutes),
            }
        )

    return {
        "week_start": monday_str,
        "week_end": sunday_str,
        "limit_minutes": limit_minutes,
        "days": days,
    }


@router.post("/week/seed")
def seed_template(payload: SeedWeekRequest) -> dict:
    """Seed a day or full week from the weekly protocol template."""
    with db_session() as conn:
        if payload.mode == "week":
            count = seed_week_blocks(conn, payload.date, overwrite=payload.overwrite)
        else:
            count = seed_day_blocks(conn, payload.date, overwrite=payload.overwrite)
    return {"inserted": count, "mode": payload.mode, "date": payload.date}


@router.post("/blocks")
def create_block(payload: BlockCreate) -> dict:
    """Create a daily/weekly time block (manual or pulled from a .md task)."""
    if payload.pillar not in PILLARS:
        raise HTTPException(status_code=400, detail=f"Pilar inválido: {payload.pillar}")
    now = datetime.now().isoformat(timespec="seconds")

    with db_session() as conn:
        pos_row = conn.execute(
            "SELECT COALESCE(MAX(position), -1) + 1 AS next_pos FROM daily_blocks WHERE date = ?",
            (payload.date,),
        ).fetchone()
        next_pos = int(pos_row["next_pos"]) if pos_row else 0
        cur = conn.execute(
            """
            INSERT INTO daily_blocks (
                date, title, pillar, block_group, estimated_minutes, energy_level,
                is_essential, is_deep_study, execution_hint, status, position,
                md_file_path, md_line_number, md_task_text, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'todo', ?, ?, ?, ?, ?, ?)
            """,
            (
                payload.date,
                payload.title.strip(),
                payload.pillar,
                payload.block_group,
                payload.estimated_minutes,
                payload.energy_level,
                1 if payload.is_essential else 0,
                1 if payload.is_deep_study else 0,
                payload.execution_hint.strip(),
                next_pos,
                payload.md_file_path,
                payload.md_line_number,
                payload.md_task_text.strip() if payload.md_task_text else None,
                now,
                now,
            ),
        )
        block_id = cur.lastrowid
        for idx, step_title in enumerate(payload.microsteps):
            if step_title.strip():
                conn.execute(
                    "INSERT INTO block_microsteps (block_id, title, done, position) VALUES (?, ?, 0, ?)",
                    (block_id, step_title.strip(), idx),
                )
        for m_pos, mat_id in enumerate(payload.material_ids):
            conn.execute(
                "INSERT OR IGNORE INTO block_materials (block_id, material_id, position) VALUES (?, ?, ?)",
                (block_id, mat_id, m_pos),
            )
        created = _fetch_blocks_with_microsteps(conn, "id = ?", (block_id,))[0]
    return created


@router.patch("/blocks/{block_id}")
def update_block(block_id: int, payload: BlockUpdate) -> dict:
    """Update a block (move across dates, toggle done, mark essential). Syncs .md if linked."""
    with db_session() as conn:
        row = conn.execute("SELECT * FROM daily_blocks WHERE id = ?", (block_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Bloco não encontrado.")
        current = dict(row)

        updates: dict[str, Any] = {}
        data = payload.model_dump(exclude_unset=True)
        for field in (
            "date",
            "title",
            "pillar",
            "block_group",
            "estimated_minutes",
            "energy_level",
            "execution_hint",
            "status",
            "position",
        ):
            if field in data and data[field] is not None:
                updates[field] = data[field]
        if "is_essential" in data and data["is_essential"] is not None:
            updates["is_essential"] = 1 if data["is_essential"] else 0
        if "is_deep_study" in data and data["is_deep_study"] is not None:
            updates["is_deep_study"] = 1 if data["is_deep_study"] else 0

        if "pillar" in updates and updates["pillar"] not in PILLARS:
            raise HTTPException(status_code=400, detail="Pilar inválido.")

        # Write-back to .md file when status flips between todo <-> done on linked block
        md_sync_info = None
        if (
            "status" in updates
            and updates["status"] in ("todo", "done")
            and updates["status"] != current["status"]
            and current["md_file_path"]
            and current["md_line_number"]
            and current["md_task_text"]
        ):
            try:
                md_sync_info = toggle_checkbox(
                    md_root=get_md_root(),
                    rel_path=current["md_file_path"],
                    line_number=int(current["md_line_number"]),
                    expected_text=current["md_task_text"],
                    checked=(updates["status"] == "done"),
                )
                updates["md_line_number"] = md_sync_info["line_number"]
            except (FileNotFoundError, MarkdownConflictError, ValueError, PermissionError) as exc:
                raise HTTPException(status_code=409, detail=f"Falha ao sincronizar .md: {exc}") from exc

        if updates:
            updates["updated_at"] = datetime.now().isoformat(timespec="seconds")
            set_clause = ", ".join(f"{k} = ?" for k in updates.keys())
            conn.execute(
                f"UPDATE daily_blocks SET {set_clause} WHERE id = ?",
                (*updates.values(), block_id),
            )

        updated = _fetch_blocks_with_microsteps(conn, "id = ?", (block_id,))[0]

    return {"block": updated, "md_synced": md_sync_info is not None}


@router.delete("/blocks/{block_id}")
def delete_block(block_id: int) -> dict:
    """Delete a block (cascades microsteps and material links)."""
    with db_session() as conn:
        cur = conn.execute("DELETE FROM daily_blocks WHERE id = ?", (block_id,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Bloco não encontrado.")
    return {"deleted": True, "id": block_id}


@router.post("/blocks/{block_id}/materials")
def attach_material_to_block(block_id: int, payload: BlockMaterialLink) -> dict:
    """Link a study material to a specific daily/weekly block."""
    with db_session() as conn:
        b = conn.execute("SELECT id FROM daily_blocks WHERE id = ?", (block_id,)).fetchone()
        if not b:
            raise HTTPException(status_code=404, detail="Bloco não encontrado.")
        m = conn.execute("SELECT id FROM study_materials WHERE id = ?", (payload.material_id,)).fetchone()
        if not m:
            raise HTTPException(status_code=404, detail="Material não encontrado.")
        pos = conn.execute(
            "SELECT COALESCE(MAX(position), -1) + 1 FROM block_materials WHERE block_id = ?",
            (block_id,),
        ).fetchone()[0]
        conn.execute(
            "INSERT OR IGNORE INTO block_materials (block_id, material_id, position) VALUES (?, ?, ?)",
            (block_id, payload.material_id, pos),
        )
        updated = _fetch_blocks_with_microsteps(conn, "id = ?", (block_id,))[0]
    return updated


@router.delete("/blocks/{block_id}/materials/{material_id}")
def detach_material_from_block(block_id: int, material_id: int) -> dict:
    """Remove a linked study material from a block."""
    with db_session() as conn:
        conn.execute(
            "DELETE FROM block_materials WHERE block_id = ? AND material_id = ?",
            (block_id, material_id),
        )
        updated = _fetch_blocks_with_microsteps(conn, "id = ?", (block_id,))
    return {"detached": True, "block": updated[0] if updated else None}


@router.post("/blocks/{block_id}/microsteps")
def add_microstep(block_id: int, payload: MicrostepCreate) -> dict:
    """Add an actionable micro-step under a block."""
    with db_session() as conn:
        exists = conn.execute("SELECT id FROM daily_blocks WHERE id = ?", (block_id,)).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail="Bloco não encontrado.")
        pos = conn.execute(
            "SELECT COALESCE(MAX(position), -1) + 1 FROM block_microsteps WHERE block_id = ?",
            (block_id,),
        ).fetchone()[0]
        cur = conn.execute(
            "INSERT INTO block_microsteps (block_id, title, done, position) VALUES (?, ?, 0, ?)",
            (block_id, payload.title.strip(), pos),
        )
        row = conn.execute("SELECT * FROM block_microsteps WHERE id = ?", (cur.lastrowid,)).fetchone()
    res = dict(row)
    res["done"] = bool(res["done"])
    return res


@router.patch("/microsteps/{step_id}")
def update_microstep(step_id: int, payload: MicrostepUpdate) -> dict:
    """Toggle or rename a micro-step."""
    with db_session() as conn:
        row = conn.execute("SELECT * FROM block_microsteps WHERE id = ?", (step_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Micro-passo não encontrado.")
        new_title = payload.title.strip() if payload.title is not None else row["title"]
        new_done = (1 if payload.done else 0) if payload.done is not None else row["done"]
        conn.execute(
            "UPDATE block_microsteps SET title = ?, done = ? WHERE id = ?",
            (new_title, new_done, step_id),
        )
        updated = conn.execute("SELECT * FROM block_microsteps WHERE id = ?", (step_id,)).fetchone()
    res = dict(updated)
    res["done"] = bool(res["done"])
    return res


@router.delete("/microsteps/{step_id}")
def delete_microstep(step_id: int) -> dict:
    """Delete a micro-step."""
    with db_session() as conn:
        cur = conn.execute("DELETE FROM block_microsteps WHERE id = ?", (step_id,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Micro-passo não encontrado.")
    return {"deleted": True, "id": step_id}


@router.post("/habits/toggle")
def toggle_habit(payload: HabitToggleRequest) -> dict:
    """One-click toggle for a daily minimum habit."""
    with db_session() as conn:
        habit = conn.execute("SELECT * FROM daily_habits WHERE id = ?", (payload.habit_id,)).fetchone()
        if not habit:
            raise HTTPException(status_code=404, detail="Hábito não encontrado.")
        existing = conn.execute(
            "SELECT * FROM habit_logs WHERE habit_id = ? AND date = ?",
            (payload.habit_id, payload.date),
        ).fetchone()
        if existing:
            new_done = 0 if existing["done"] else 1
            conn.execute("UPDATE habit_logs SET done = ? WHERE id = ?", (new_done, existing["id"]))
        else:
            new_done = 1
            conn.execute(
                "INSERT INTO habit_logs (habit_id, date, done) VALUES (?, ?, 1)",
                (payload.habit_id, payload.date),
            )
    return {"habit_id": payload.habit_id, "date": payload.date, "done": bool(new_done)}


@router.post("/habits")
def create_habit(payload: HabitCreate) -> dict:
    """Add a new daily habit."""
    with db_session() as conn:
        pos = conn.execute("SELECT COALESCE(MAX(position), -1) + 1 FROM daily_habits").fetchone()[0]
        cur = conn.execute(
            "INSERT INTO daily_habits (title, pillar, estimated_minutes, active, position) VALUES (?, ?, ?, 1, ?)",
            (payload.title.strip(), payload.pillar, payload.estimated_minutes, pos),
        )
        row = conn.execute("SELECT * FROM daily_habits WHERE id = ?", (cur.lastrowid,)).fetchone()
    return dict(row)


@router.delete("/habits/{habit_id}")
def delete_habit(habit_id: int) -> dict:
    """Deactivate a daily habit."""
    with db_session() as conn:
        conn.execute("UPDATE daily_habits SET active = 0 WHERE id = ?", (habit_id,))
    return {"deleted": True, "id": habit_id}


@router.post("/carryover/resolve")
def resolve_carryover(payload: CarryoverResolveRequest) -> dict:
    """Guilt-free reorganization of unfinished tasks from prior days."""
    today_d = date.fromisoformat(payload.today_date)
    now = datetime.now().isoformat(timespec="seconds")

    with db_session() as conn:
        # Compute candidate days in next 6 days for auto-spreading without overloading
        candidate_dates = [(today_d + timedelta(days=i)).isoformat() for i in range(1, 7)]
        loads: dict[str, int] = {}
        for d_str in candidate_dates:
            r = conn.execute(
                "SELECT COALESCE(SUM(estimated_minutes), 0) AS mins FROM daily_blocks WHERE date = ? AND status != 'backlog' AND is_deep_study = 1",
                (d_str,),
            ).fetchone()
            loads[d_str] = int(r["mins"]) if r else 0

        processed = 0
        for item in payload.actions:
            row = conn.execute("SELECT * FROM daily_blocks WHERE id = ?", (item.block_id,)).fetchone()
            if not row:
                continue
            if item.action == "move_today":
                conn.execute(
                    "UPDATE daily_blocks SET date = ?, status = 'todo', updated_at = ? WHERE id = ?",
                    (payload.today_date, now, item.block_id),
                )
            elif item.action == "spread_week":
                lightest_day = min(candidate_dates, key=lambda d_str: loads[d_str])
                conn.execute(
                    "UPDATE daily_blocks SET date = ?, status = 'todo', updated_at = ? WHERE id = ?",
                    (lightest_day, now, item.block_id),
                )
                if row["is_deep_study"]:
                    loads[lightest_day] += int(row["estimated_minutes"])
            elif item.action == "backlog":
                conn.execute(
                    "UPDATE daily_blocks SET status = 'backlog', updated_at = ? WHERE id = ?",
                    (now, item.block_id),
                )
            elif item.action == "done":
                conn.execute(
                    "UPDATE daily_blocks SET status = 'done', updated_at = ? WHERE id = ?",
                    (now, item.block_id),
                )
                if row["md_file_path"] and row["md_line_number"] and row["md_task_text"]:
                    try:
                        toggle_checkbox(
                            get_md_root(),
                            row["md_file_path"],
                            int(row["md_line_number"]),
                            row["md_task_text"],
                            True,
                        )
                    except Exception:
                        pass
            processed += 1

    return {"resolved": processed}


@router.post("/today/close")
def close_day(payload: CloseDayRequest) -> dict:
    """Ritual 'Fechar Dia': record completion rate, 2-line reflection, and resolve pendencies."""
    today_d = date.fromisoformat(payload.date)
    tomorrow_str = (today_d + timedelta(days=1)).isoformat()
    now = datetime.now().isoformat(timespec="seconds")

    with db_session() as conn:
        blocks = _fetch_blocks_with_microsteps(conn, "date = ? AND status != 'backlog'", (payload.date,))
        total_blocks = len(blocks)
        completed_blocks = sum(1 for b in blocks if b["status"] == "done")
        completion_rate = round((completed_blocks / total_blocks) * 100, 1) if total_blocks > 0 else 0.0
        planned_minutes = sum(b["estimated_minutes"] for b in blocks)
        focused_row = conn.execute(
            "SELECT COALESCE(SUM(actual_minutes), 0) AS total FROM focus_sessions WHERE date = ?",
            (payload.date,),
        ).fetchone()
        focused_minutes = int(focused_row["total"]) if focused_row else 0

        # Apply resolution for pending blocks
        moved_tomorrow = 0
        moved_backlog = 0
        actions_map = {a.block_id: a.action for a in payload.pending_actions}
        for b in blocks:
            if b["status"] == "todo":
                act = actions_map.get(b["id"], "move_tomorrow")
                if act == "move_tomorrow":
                    conn.execute(
                        "UPDATE daily_blocks SET date = ?, updated_at = ? WHERE id = ?",
                        (tomorrow_str, now, b["id"]),
                    )
                    moved_tomorrow += 1
                elif act == "backlog":
                    conn.execute(
                        "UPDATE daily_blocks SET status = 'backlog', updated_at = ? WHERE id = ?",
                        (now, b["id"]),
                    )
                    moved_backlog += 1

        conn.execute(
            """
            INSERT INTO daily_reviews (
                date, total_blocks, completed_blocks, completion_rate,
                planned_minutes, focused_minutes, worked_well, blocked_by,
                energy_rating, closed_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(date) DO UPDATE SET
                total_blocks = excluded.total_blocks,
                completed_blocks = excluded.completed_blocks,
                completion_rate = excluded.completion_rate,
                planned_minutes = excluded.planned_minutes,
                focused_minutes = excluded.focused_minutes,
                worked_well = excluded.worked_well,
                blocked_by = excluded.blocked_by,
                energy_rating = excluded.energy_rating,
                closed_at = excluded.closed_at
            """,
            (
                payload.date,
                total_blocks,
                completed_blocks,
                completion_rate,
                planned_minutes,
                focused_minutes,
                payload.worked_well.strip(),
                payload.blocked_by.strip(),
                payload.energy_rating,
                now,
            ),
        )

    return {
        "date": payload.date,
        "total_blocks": total_blocks,
        "completed_blocks": completed_blocks,
        "completion_rate": completion_rate,
        "planned_minutes": planned_minutes,
        "focused_minutes": focused_minutes,
        "moved_tomorrow": moved_tomorrow,
        "moved_backlog": moved_backlog,
    }
