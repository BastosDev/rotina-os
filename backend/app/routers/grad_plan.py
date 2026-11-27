"""Graduate School Strategic Plan (Pós-Graduação 2028+) & 5-pillar dashboard routes."""

from __future__ import annotations

from datetime import date, timedelta
from fastapi import APIRouter, HTTPException

from ..config import PILLARS, get_md_root
from ..database import db_session
from ..markdown_engine import compute_pillar_md_stats, scan_all_markdown
from ..models import GradProfileUpdate, MilestoneCreate, MilestoneUpdate, ScholarshipUpdate

router = APIRouter(tags=["grad_plan"])

TRACKS_INFO = [
    {
        "id": "trilha_a",
        "name": "Trilha A — Computação Científica & Física Computacional",
        "summary": "Simulação numérica de fenômenos físicos (EDOs/EDPs, Monte Carlo, C++/Python).",
        "scholarships": "KAUST (AMCS), MEXT Research, Erasmus Mundus (HPC/SciComp), DAAD",
    },
    {
        "id": "trilha_b",
        "name": "Trilha B — Dados Científicos & SciML / IA Aplicada",
        "summary": "Pipelines de dados, estatística, PINNs e ML aplicado a dados astronômicos/climáticos/físicos.",
        "scholarships": "KAUST (AMCS/CS), GKS Graduate, Erasmus Mundus (Big Data/AI), MEXT Research",
    },
    {
        "id": "trilha_c",
        "name": "Trilha C — Algoritmos, HPC & Sistemas",
        "summary": "Computação paralela (C++/OpenMP/GPU), sistemas distribuídos e otimização extrema.",
        "scholarships": "MEXT Research (RIKEN), Erasmus Mundus (EUMaster4HPC), DAAD, CERN/CNPEM",
    },
]


@router.get("/grad-plan")
def get_grad_plan() -> dict:
    """Return 5-pillar dashboard, graduate profile KPIs, quarterly milestones, and 6 target scholarships."""
    files = scan_all_markdown(get_md_root())
    md_stats = compute_pillar_md_stats(files)

    since_7d = (date.today() - timedelta(days=6)).isoformat()
    with db_session() as conn:
        profile = dict(conn.execute("SELECT * FROM grad_profile WHERE id = 1").fetchone())
        milestones = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM grad_milestones ORDER BY position ASC, id ASC"
            ).fetchall()
        ]
        scholarships = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM grad_scholarships ORDER BY priority ASC"
            ).fetchall()
        ]
        focus_rows = conn.execute(
            "SELECT pillar, COALESCE(SUM(actual_minutes), 0) AS mins FROM focus_sessions WHERE date >= ? GROUP BY pillar",
            (since_7d,),
        ).fetchall()
        focus_map = {r["pillar"]: int(r["mins"]) for r in focus_rows}

        blocks_7d = conn.execute(
            """
            SELECT pillar,
                   COUNT(*) AS total,
                   SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END) AS done
            FROM daily_blocks
            WHERE date >= ? AND status != 'backlog'
            GROUP BY pillar
            """,
            (since_7d,),
        ).fetchall()
        blocks_map = {
            r["pillar"]: {"total": int(r["total"]), "done": int(r["done"] or 0)}
            for r in blocks_7d
        }

    pillars_dashboard = []
    for pid, meta in PILLARS.items():
        ms = md_stats[pid]
        blk = blocks_map.get(pid, {"total": 0, "done": 0})
        weekly_adherence = round((blk["done"] / blk["total"]) * 100, 1) if blk["total"] > 0 else 0.0
        pillars_dashboard.append(
            {
                "id": pid,
                "label": meta["label"],
                "short": meta["short"],
                "color": meta["color"],
                "description": meta["description"],
                "md_total": ms["total"],
                "md_completed": ms["completed"],
                "md_pct": ms["pct"],
                "focused_minutes_7d": focus_map.get(pid, 0),
                "weekly_blocks_total": blk["total"],
                "weekly_blocks_done": blk["done"],
                "weekly_adherence_pct": weekly_adherence,
            }
        )

    return {
        "pillars": pillars_dashboard,
        "profile": profile,
        "milestones": milestones,
        "scholarships": scholarships,
        "tracks": TRACKS_INFO,
    }


@router.patch("/grad-plan/profile")
def update_grad_profile(payload: GradProfileUpdate) -> dict:
    """Update graduate school KPIs (CR, reserve, DET/TOEFL, track, IC, CP Club)."""
    data = payload.model_dump(exclude_unset=True)
    if not data:
        raise HTTPException(status_code=400, detail="Nenhum campo para atualizar.")

    with db_session() as conn:
        set_clause = ", ".join(f"{k} = ?" for k in data.keys())
        conn.execute(f"UPDATE grad_profile SET {set_clause} WHERE id = 1", tuple(data.values()))
        updated = dict(conn.execute("SELECT * FROM grad_profile WHERE id = 1").fetchone())
    return updated


@router.post("/grad-plan/milestones")
def create_milestone(payload: MilestoneCreate) -> dict:
    """Create a custom quarterly milestone."""
    with db_session() as conn:
        pos = conn.execute("SELECT COALESCE(MAX(position), -1) + 1 FROM grad_milestones").fetchone()[0]
        cur = conn.execute(
            """
            INSERT INTO grad_milestones (horizon, quarter, title, category, due_date, status, notes, position)
            VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)
            """,
            (
                payload.horizon,
                payload.quarter,
                payload.title.strip(),
                payload.category,
                payload.due_date,
                payload.notes.strip(),
                pos,
            ),
        )
        row = conn.execute("SELECT * FROM grad_milestones WHERE id = ?", (cur.lastrowid,)).fetchone()
    return dict(row)


@router.patch("/grad-plan/milestones/{milestone_id}")
def update_milestone(milestone_id: int, payload: MilestoneUpdate) -> dict:
    """Update milestone status/notes."""
    data = payload.model_dump(exclude_unset=True)
    if not data:
        raise HTTPException(status_code=400, detail="Nenhum campo para atualizar.")

    with db_session() as conn:
        exists = conn.execute("SELECT id FROM grad_milestones WHERE id = ?", (milestone_id,)).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail="Marco não encontrado.")
        set_clause = ", ".join(f"{k} = ?" for k in data.keys())
        conn.execute(f"UPDATE grad_milestones SET {set_clause} WHERE id = ?", (*data.values(), milestone_id))
        row = conn.execute("SELECT * FROM grad_milestones WHERE id = ?", (milestone_id,)).fetchone()
    return dict(row)


@router.patch("/grad-plan/scholarships/{scholarship_id}")
def update_scholarship(scholarship_id: int, payload: ScholarshipUpdate) -> dict:
    """Update scholarship tracking status/notes."""
    data = payload.model_dump(exclude_unset=True)
    if not data:
        raise HTTPException(status_code=400, detail="Nenhum campo para atualizar.")

    with db_session() as conn:
        exists = conn.execute("SELECT id FROM grad_scholarships WHERE id = ?", (scholarship_id,)).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail="Bolsa não encontrada.")
        set_clause = ", ".join(f"{k} = ?" for k in data.keys())
        conn.execute(f"UPDATE grad_scholarships SET {set_clause} WHERE id = ?", (*data.values(), scholarship_id))
        row = conn.execute("SELECT * FROM grad_scholarships WHERE id = ?", (scholarship_id,)).fetchone()
    return dict(row)
