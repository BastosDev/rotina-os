"""Markdown roadmaps, atomic toggle write-back, and Brain Dump inbox routes."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query

from ..config import PILLARS, get_md_root
from ..database import db_session
from ..markdown_engine import (
    MarkdownConflictError,
    append_inbox_item,
    compute_pillar_md_stats,
    parse_markdown_file,
    scan_all_markdown,
    toggle_checkbox,
)
from ..models import InboxCaptureRequest, ToggleTaskRequest

router = APIRouter(tags=["roadmaps"])


@router.get("/roadmaps")
def list_roadmaps() -> dict:
    """List all discovered markdown files, tasks, and per-pillar completion stats."""
    md_root = get_md_root()
    files = scan_all_markdown(md_root)
    pillar_stats = compute_pillar_md_stats(files)
    total_tasks = sum(f["total_tasks"] for f in files if not f["is_inbox"])
    completed_tasks = sum(f["completed_tasks"] for f in files if not f["is_inbox"])

    return {
        "md_root": str(md_root),
        "summary": {
            "total_files": len(files),
            "total_tasks": total_tasks,
            "completed_tasks": completed_tasks,
            "progress_pct": round((completed_tasks / total_tasks) * 100, 1) if total_tasks else 0.0,
        },
        "pillar_stats": list(pillar_stats.values()),
        "files": files,
    }


@router.get("/roadmaps/tasks")
def search_roadmap_tasks(
    pillar: str | None = Query(default=None),
    status: str | None = Query(default=None),
    q: str | None = Query(default=None),
) -> dict:
    """Return flat list of tasks across all .md files for quick search / picker / Ctrl+K."""
    files = scan_all_markdown(get_md_root())
    q_low = q.strip().lower() if q else None
    items: list[dict] = []
    for f in files:
        for t in f["tasks"]:
            if pillar and t["pillar"] != pillar:
                continue
            if status == "todo" and t["checked"]:
                continue
            if status == "done" and not t["checked"]:
                continue
            if q_low:
                hay = f"{t['text']} {t['section_label']} {t['file_title']}".lower()
                if q_low not in hay:
                    continue
            items.append(t)
    return {"count": len(items), "tasks": items}


@router.get("/roadmaps/file")
def get_roadmap_file(path: str = Query(...)) -> dict:
    """Return parsed details and raw content for one markdown file."""
    md_root = get_md_root()
    norm = path.replace("\\", "/").lstrip("/")
    target = (md_root / norm).resolve()
    root_resolved = md_root.resolve()
    if root_resolved != target and root_resolved not in target.parents:
        raise HTTPException(status_code=403, detail="Caminho não permitido.")
    if not target.exists() or target.suffix.lower() != ".md":
        raise HTTPException(status_code=404, detail="Arquivo .md não encontrado.")
    return parse_markdown_file(md_root, target)


@router.post("/roadmaps/toggle")
def toggle_roadmap_task(payload: ToggleTaskRequest) -> dict:
    """Atomically toggle a checkbox in the .md file and sync linked daily_blocks."""
    md_root = get_md_root()
    try:
        result = toggle_checkbox(
            md_root=md_root,
            rel_path=payload.file_path,
            line_number=payload.line_number,
            expected_text=payload.expected_text,
            checked=payload.checked,
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except MarkdownConflictError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    new_status = "done" if payload.checked else "todo"
    with db_session() as conn:
        conn.execute(
            """
            UPDATE daily_blocks
            SET status = ?, md_line_number = ?
            WHERE md_file_path = ? AND md_task_text = ?
            """,
            (new_status, result["line_number"], payload.file_path, payload.expected_text.strip()),
        )

    return result


@router.get("/inbox")
def get_inbox() -> dict:
    """Return Brain Dump items from Todo Dia/inbox.md."""
    files = scan_all_markdown(get_md_root())
    inbox = next((f for f in files if f["is_inbox"]), None)
    if inbox is None:
        return {"file_path": "Todo Dia/inbox.md", "tasks": [], "total_tasks": 0, "completed_tasks": 0}
    return inbox


@router.post("/inbox")
def capture_to_inbox(payload: InboxCaptureRequest) -> dict:
    """Quick 3-second Brain Dump capture directly into Todo Dia/inbox.md."""
    task = append_inbox_item(get_md_root(), payload.text, payload.tag)
    return {"saved": True, "task": task, "pillars": PILLARS}
