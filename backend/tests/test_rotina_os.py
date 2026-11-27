"""Comprehensive test suite for Rotina OS markdown engine, database, and FastAPI endpoints."""

from __future__ import annotations

import os
import shutil
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import get_md_root
from app.database import init_db
from app.main import app
from app.markdown_engine import (
    MarkdownConflictError,
    append_inbox_item,
    scan_all_markdown,
    toggle_checkbox,
)


def test_real_workspace_markdown_parsing():
    """Verify all user .md files parse cleanly without error and cover the 5 pillars."""
    real_root = Path(__file__).resolve().parents[3]
    files = scan_all_markdown(real_root)
    paths = {f["file_path"] for f in files}

    assert "Todo Dia/plano_t_tico_e_cronograma_p_s_grad_ifba.md" in paths
    assert "Todo Dia/rotina_saude_e_treino.md" in paths
    assert "Todo Dia/inbox.md" in paths
    assert "1xPorSem/ifba_semestre_atual.md" in paths
    assert "1xPorSem/roadmap_dados_e_engenharia_de_dados_modo_mext_vs_acelera_o.md" in paths
    assert "1xPorSem/roadmap_de_f_sica_computacional_do_zero_ao_avan_ado.md" in paths
    assert "1xPorSem/roadmap_de_ingl_s_toefl_ibt_e_det_para_p_s_gradua_o.md" in paths
    assert "roadmap_de_japon_s_mext_gakubu_exatas.md" in paths

    total_tasks = sum(f["total_tasks"] for f in files)
    assert total_tasks >= 130

    # Ensure already-checked items in Dados remain checked
    dados = next(f for f in files if "roadmap_dados" in f["file_path"])
    assert dados["completed_tasks"] == 8

    # Ensure LaTeX continuation lines are attached cleanly to Physics tasks
    fisica = next(f for f in files if "f_sica_computacional" in f["file_path"])
    euler_task = next(t for t in fisica["tasks"] if "Método de Euler" in t["text"])
    assert "$$x(t + \\Delta t)" in euler_task["display_text"]


def test_atomic_toggle_preserves_crlf_and_exact_diff(tmp_path: Path):
    """Toggle must flip only [ ] <-> [x] and preserve CRLF/bullet/other lines byte-for-byte."""
    sample = tmp_path / "Todo Dia" / "sample.md"
    sample.parent.mkdir(parents=True, exist_ok=True)
    original_bytes = (
        "# Plano\r\n\r\n* [ ] Primeira tarefa\r\n  * [ ] Subtarefa aninhada\r\n- [x] Já concluída\r\n"
    )
    with open(sample, "w", encoding="utf-8", newline="") as f:
        f.write(original_bytes)

    res = toggle_checkbox(tmp_path, "Todo Dia/sample.md", 4, "Subtarefa aninhada", True)
    assert res["checked"] is True
    assert res["line_number"] == 4

    with open(sample, "r", encoding="utf-8", newline="") as f:
        after = f.read()

    expected = (
        "# Plano\r\n\r\n* [ ] Primeira tarefa\r\n  * [x] Subtarefa aninhada\r\n- [x] Já concluída\r\n"
    )
    assert after == expected

    # Toggle back
    toggle_checkbox(tmp_path, "Todo Dia/sample.md", 4, "Subtarefa aninhada", False)
    with open(sample, "r", encoding="utf-8", newline="") as f:
        restored = f.read()
    assert restored == original_bytes


def test_toggle_conflict_raises(tmp_path: Path):
    """Mismatched line text must raise MarkdownConflictError instead of corrupting the file."""
    sample = tmp_path / "test.md"
    sample.write_text("* [ ] Tarefa original\n", encoding="utf-8")

    with pytest.raises(MarkdownConflictError):
        toggle_checkbox(tmp_path, "test.md", 1, "Texto diferente", True)


def test_append_inbox_item(tmp_path: Path):
    """Brain dump should create or append cleanly to Todo Dia/inbox.md."""
    task = append_inbox_item(tmp_path, "Revisar edital KAUST AMCS", tag="pos")
    assert "Revisar edital KAUST AMCS [#pos]" in task["text"]
    inbox_path = tmp_path / "Todo Dia" / "inbox.md"
    assert inbox_path.exists()
    content = inbox_path.read_text(encoding="utf-8")
    assert "- [ ] Revisar edital KAUST AMCS [#pos]" in content


@pytest.fixture()
def isolated_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    """Create isolated MD_ROOT (copied from workspace) and isolated SQLite DB for API tests."""
    real_root = Path(__file__).resolve().parents[3]
    md_dir = tmp_path / "md_workspace"
    for folder in ("Todo Dia", "1xPorSem", "1x por mês"):
        src = real_root / folder
        if src.exists():
            shutil.copytree(src, md_dir / folder)
    root_md = real_root / "roadmap_de_japon_s_mext_gakubu_exatas.md"
    if root_md.exists():
        shutil.copy2(root_md, md_dir / root_md.name)

    db_file = tmp_path / "rotina_test.db"
    materials_dir = tmp_path / "materiais"
    monkeypatch.setenv("ROTINA_MD_ROOT", str(md_dir))
    monkeypatch.setenv("ROTINA_DB_PATH", str(db_file))
    monkeypatch.setenv("ROTINA_MATERIALS_DIR", str(materials_dir))
    init_db(db_file)

    with TestClient(app) as client:
        yield client, md_dir


def test_end_to_end_api_flow(isolated_client):
    """Verify full API lifecycle: roadmaps, today, week, microsteps, carryover, close day, timer, grad-plan, analytics."""
    client, md_dir = isolated_client

    # 1. Health & Roadmaps
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"

    r = client.get("/api/roadmaps")
    assert r.status_code == 200
    roadmaps_data = r.json()
    assert roadmaps_data["summary"]["total_files"] >= 8

    # 2. Brain Dump capture
    r = client.post("/api/inbox", json={"text": "Pesquisar bolsa ELAP Canadá", "tag": "pos"})
    assert r.status_code == 200
    assert "Pesquisar bolsa ELAP Canadá" in r.json()["task"]["text"]
    assert "Pesquisar bolsa ELAP Canadá" in (md_dir / "Todo Dia" / "inbox.md").read_text(encoding="utf-8")

    # 3. Today & Week auto-seed
    today_str = "2026-11-25"
    r = client.get(f"/api/today?date={today_str}")
    assert r.status_code == 200
    today_data = r.json()
    assert len(today_data["blocks"]) >= 4
    assert len(today_data["habits"]) == 4

    r = client.get(f"/api/week?start={today_str}")
    assert r.status_code == 200
    assert len(r.json()["days"]) == 7

    # 4. Pull a .md task into Today, add microsteps, toggle done -> verifies real .md write-back!
    saude_file = next(f for f in roadmaps_data["files"] if "rotina_saude_e_treino" in f["file_path"])
    first_task = saude_file["tasks"][0]

    r = client.post(
        "/api/blocks",
        json={
            "date": today_str,
            "title": first_task["text"],
            "pillar": first_task["pillar"],
            "estimated_minutes": 45,
            "is_essential": True,
            "is_deep_study": False,
            "md_file_path": first_task["file_path"],
            "md_line_number": first_task["line_number"],
            "md_task_text": first_task["text"],
        },
    )
    assert r.status_code == 200
    created_block = r.json()
    block_id = created_block["id"]

    # Microstep add & toggle
    r = client.post(f"/api/blocks/{block_id}/microsteps", json={"title": "Aquecimento 10 min"})
    assert r.status_code == 200
    step_id = r.json()["id"]
    r = client.patch(f"/api/microsteps/{step_id}", json={"done": True})
    assert r.status_code == 200
    assert r.json()["done"] is True

    # Toggle block done -> writes [x] into copied .md
    r = client.patch(f"/api/blocks/{block_id}", json={"status": "done"})
    assert r.status_code == 200
    assert r.json()["md_synced"] is True
    saude_text = (md_dir / first_task["file_path"]).read_text(encoding="utf-8")
    assert f"* [x] {first_task['text']}" in saude_text

    # Move block to Thursday (Week drag/reschedule)
    r = client.patch(f"/api/blocks/{block_id}", json={"date": "2026-11-26"})
    assert r.status_code == 200
    assert r.json()["block"]["date"] == "2026-11-26"

    # 5. Log Pomodoro focus session
    r = client.post(
        "/api/timer/sessions",
        json={
            "block_id": block_id,
            "date": today_str,
            "pillar": "pos_grad",
            "planned_minutes": 25,
            "actual_minutes": 25,
            "mode": "focus_only",
        },
    )
    assert r.status_code == 200

    # 6. Toggle habit & Close Day
    habit_id = today_data["habits"][0]["id"]
    r = client.post("/api/habits/toggle", json={"habit_id": habit_id, "date": today_str})
    assert r.status_code == 200
    assert r.json()["done"] is True

    r = client.post(
        "/api/today/close",
        json={
            "date": today_str,
            "worked_well": "Foco único ajudou a iniciar Física",
            "blocked_by": "Sono após almoço",
            "energy_rating": 4,
            "pending_actions": [],
        },
    )
    assert r.status_code == 200
    assert r.json()["focused_minutes"] == 25

    # 7. Grad Plan & Analytics
    r = client.get("/api/grad-plan")
    assert r.status_code == 200
    gp = r.json()
    assert len(gp["pillars"]) == 5
    assert len(gp["scholarships"]) == 6
    assert len(gp["milestones"]) >= 9

    r = client.patch("/api/grad-plan/profile", json={"current_cr": 8.05, "reserve_brl": 1200})
    assert r.status_code == 200
    assert r.json()["current_cr"] == 8.05

    r = client.get(f"/api/analytics/weekly?end_date={today_str}")
    assert r.status_code == 200
    an = r.json()
    assert an["summary"]["total_focused_minutes"] == 25
    assert len(an["daily_series"]) == 7


def test_materials_library_pdf_upload_and_reader(isolated_client, monkeypatch: pytest.MonkeyPatch):
    """Verify curated materials seed, PDF upload/serve validation, block material linking, and Reader Mode."""
    client, _ = isolated_client

    # 1. Curated seed covers all categories
    r = client.get("/api/materials")
    assert r.status_code == 200
    mats = r.json()["materials"]
    assert len(mats) >= 25
    cats = {m["category"] for m in mats}
    assert {"ingles", "japones", "estagio_dados", "fisica_pos", "ifba"}.issubset(cats)

    # 2. Reject invalid non-PDF upload
    bad = client.post(
        "/api/materials/upload",
        files={"file": ("fake.pdf", b"NOT_A_PDF_HEADER", "application/pdf")},
        data={"title": "Fake", "pillar": "pos_grad", "category": "fisica_pos"},
    )
    assert bad.status_code == 400

    # 3. Upload real PDF into Halliday placeholder card and serve inline
    halliday = next(m for m in mats if m["slug"] == "pdf-halliday-vol1")
    sample_pdf = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n"
    up = client.post(
        "/api/materials/upload",
        files={"file": ("halliday_vol1.pdf", sample_pdf, "application/pdf")},
        data={"material_id": str(halliday["id"])},
    )
    assert up.status_code == 200
    up_data = up.json()
    assert up_data["kind"] == "pdf"
    assert up_data["file_url"] == f"/api/materials/{halliday['id']}/file"

    served = client.get(up_data["file_url"])
    assert served.status_code == 200
    assert served.headers["content-type"].startswith("application/pdf")
    assert served.content == sample_pdf

    # Update last_page and quick_note
    upd = client.patch(
        f"/api/materials/{halliday['id']}",
        json={"last_page": 42, "quick_note": "Resolver ex. 12 do cap. 4"},
    )
    assert upd.status_code == 200
    assert upd.json()["last_page"] == 42

    # 4. Today blocks carry execution_hint, seeded microsteps, and linked materials
    today_res = client.get("/api/today?date=2026-11-26").json()  # Thursday
    physics_block = next(b for b in today_res["blocks"] if "Física Computacional" in b["title"])
    assert physics_block["execution_hint"] != ""
    assert len(physics_block["microsteps"]) >= 2
    assert len(physics_block["materials"]) >= 1

    # Link & unlink another material on the block
    sqlbolt = next(m for m in mats if m["slug"] == "sqlbolt")
    att = client.post(f"/api/blocks/{physics_block['id']}/materials", json={"material_id": sqlbolt["id"]})
    assert att.status_code == 200
    assert any(m["id"] == sqlbolt["id"] for m in att.json()["materials"])
    det = client.delete(f"/api/blocks/{physics_block['id']}/materials/{sqlbolt['id']}")
    assert det.status_code == 200
    assert not any(m["id"] == sqlbolt["id"] for m in det.json()["block"]["materials"])

    # 5. Reader Mode rejects localhost SSRF and parses clean HTML
    ssrf = client.post("/api/materials/reader", json={"url": "http://127.0.0.1:8000/api/health"})
    assert ssrf.status_code == 400

    class _FakeResp:
        status_code = 200
        url = "https://example.org/article"
        text = (
            "<html><head><title>Quantum Simulation</title></head>"
            "<body><nav>Menu</nav><h1>Introduction</h1>"
            "<p>Computational physics connects differential equations with numerical solvers in Python.</p>"
            "<p>Symplectic integrators like Velocity Verlet preserve orbital energy over long simulations.</p>"
            "</body></html>"
        )

    class _FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def get(self, url):
            return _FakeResp()

    import app.routers.materials as mat_mod
    monkeypatch.setattr(mat_mod.httpx, "Client", _FakeClient)
    monkeypatch.setattr(mat_mod, "_validate_public_http_url", lambda u: u)

    ext = client.post("/api/materials/reader", json={"url": "https://example.org/article"})
    assert ext.status_code == 200
    ext_data = ext.json()
    assert ext_data["blocked"] is False
    assert ext_data["title"] == "Quantum Simulation"
    assert len(ext_data["blocks"]) == 3

