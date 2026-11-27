"""Study Materials Library: CRUD, local PDF upload/serving, and Smart Reader Mode extractor."""

from __future__ import annotations

import html
import ipaddress
import re
import socket
import uuid
from datetime import datetime
from html.parser import HTMLParser
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import httpx
from fastapi import APIRouter, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse

from ..config import MATERIAL_CATEGORIES, PILLARS, get_materials_dir
from ..database import db_session
from ..models import MaterialCreate, MaterialUpdate, ReaderExtractRequest

router = APIRouter(tags=["materials"])

MAX_PDF_BYTES = 100 * 1024 * 1024  # 100 MB


def serialize_material(row: Any) -> dict[str, Any]:
    """Convert a SQLite study_materials row into API dictionary with file_url."""
    d = dict(row)
    d["file_url"] = f"/api/materials/{d['id']}/file" if d.get("file_name") else None
    return d


def _validate_public_http_url(raw_url: str) -> str:
    """Validate http(s) URL and reject loopback/private/link-local targets (SSRF protection)."""
    url = raw_url.strip()
    if not url.startswith(("http://", "https://")):
        url = f"https://{url}"
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise HTTPException(status_code=400, detail="URL inválida. Use http:// ou https://.")

    host = parsed.hostname.lower()
    if host in {"localhost", "localhost.localdomain"} or host.endswith(".local"):
        raise HTTPException(status_code=400, detail="Endereços locais não são permitidos no Modo Leitura.")

    try:
        infos = socket.getaddrinfo(host, None)
        for info in infos:
            ip_str = info[4][0].split("%")[0]
            ip_obj = ipaddress.ip_address(ip_str)
            if (
                ip_obj.is_private
                or ip_obj.is_loopback
                or ip_obj.is_link_local
                or ip_obj.is_reserved
                or ip_obj.is_multicast
            ):
                raise HTTPException(status_code=400, detail="IPs internos/privados não são permitidos.")
    except HTTPException:
        raise
    except socket.gaierror:
        # Let httpx return a clean network error if DNS fails later
        pass

    return url


class _ArticleHTMLParser(HTMLParser):
    """Lightweight stdlib HTML extractor for distraction-free Reading Mode."""

    SKIP_TAGS = {"script", "style", "nav", "header", "footer", "aside", "noscript", "svg", "form"}
    BLOCK_TAGS = {"h1", "h2", "h3", "p", "blockquote", "li"}

    def __init__(self) -> None:
        super().__init__()
        self._skip_depth = 0
        self._in_title = False
        self._current_tag: str | None = None
        self._buf: list[str] = []
        self.title: str = ""
        self.blocks: list[dict[str, str]] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        t = tag.lower()
        if t in self.SKIP_TAGS:
            self._skip_depth += 1
            return
        if self._skip_depth > 0:
            return
        if t == "title":
            self._in_title = True
            self._buf = []
        elif t in self.BLOCK_TAGS and self._current_tag is None:
            self._current_tag = t
            self._buf = []

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t in self.SKIP_TAGS:
            if self._skip_depth > 0:
                self._skip_depth -= 1
            return
        if self._skip_depth > 0:
            return
        if t == "title" and self._in_title:
            self._in_title = False
            self.title = re.sub(r"\s+", " ", html.unescape("".join(self._buf))).strip()
            self._buf = []
        elif t == self._current_tag:
            text = re.sub(r"\s+", " ", html.unescape("".join(self._buf))).strip()
            self._current_tag = None
            self._buf = []
            if t in ("h1", "h2", "h3"):
                if len(text) >= 4:
                    self.blocks.append({"type": t, "text": text})
            elif len(text) >= 25:
                self.blocks.append({"type": t, "text": text})

    def handle_data(self, data: str) -> None:
        if self._skip_depth > 0:
            return
        if self._in_title or self._current_tag is not None:
            self._buf.append(data)


@router.get("/materials")
def list_materials(
    category: str | None = Query(default=None),
    pillar: str | None = Query(default=None),
    kind: str | None = Query(default=None),
    q: str | None = Query(default=None),
) -> dict:
    """List curated and user-uploaded study materials with optional filtering."""
    clauses: list[str] = []
    params: list[Any] = []

    if category:
        clauses.append("category = ?")
        params.append(category)
    if pillar:
        clauses.append("pillar = ?")
        params.append(pillar)
    if kind:
        clauses.append("kind = ?")
        params.append(kind)
    if q and q.strip():
        like = f"%{q.strip().lower()}%"
        clauses.append("(LOWER(title) LIKE ? OR LOWER(subtheme) LIKE ? OR LOWER(how_to_use) LIKE ? OR LOWER(where_to_use) LIKE ?)")
        params.extend([like, like, like, like])

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    with db_session() as conn:
        rows = conn.execute(
            f"SELECT * FROM study_materials {where_sql} ORDER BY category ASC, id ASC",
            tuple(params),
        ).fetchall()

    return {
        "categories": list(MATERIAL_CATEGORIES.values()),
        "materials": [serialize_material(r) for r in rows],
    }


@router.post("/materials")
def create_material(payload: MaterialCreate) -> dict:
    """Create a new external link or placeholder material."""
    if payload.pillar not in PILLARS:
        raise HTTPException(status_code=400, detail=f"Pilar inválido: {payload.pillar}")
    if payload.category not in MATERIAL_CATEGORIES:
        raise HTTPException(status_code=400, detail=f"Categoria inválida: {payload.category}")

    now = datetime.now().isoformat(timespec="seconds")
    clean_url = (payload.url or "").strip()
    if clean_url and not clean_url.startswith(("http://", "https://")):
        clean_url = f"https://{clean_url}"

    with db_session() as conn:
        cur = conn.execute(
            """
            INSERT INTO study_materials (
                slug, title, pillar, category, subtheme, kind, url,
                how_to_use, where_to_use, last_page, quick_note, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
            """,
            (
                f"custom-{uuid.uuid4().hex[:10]}",
                payload.title.strip(),
                payload.pillar,
                payload.category,
                payload.subtheme.strip(),
                payload.kind,
                clean_url,
                payload.how_to_use.strip(),
                payload.where_to_use.strip(),
                payload.quick_note.strip(),
                now,
                now,
            ),
        )
        row = conn.execute("SELECT * FROM study_materials WHERE id = ?", (cur.lastrowid,)).fetchone()
    return serialize_material(row)


@router.patch("/materials/{material_id}")
def update_material(material_id: int, payload: MaterialUpdate) -> dict:
    """Update material metadata, last read PDF page, or quick study notes."""
    data = payload.model_dump(exclude_unset=True)
    if not data:
        raise HTTPException(status_code=400, detail="Nenhum campo enviado.")

    if "pillar" in data and data["pillar"] not in PILLARS:
        raise HTTPException(status_code=400, detail="Pilar inválido.")
    if "category" in data and data["category"] not in MATERIAL_CATEGORIES:
        raise HTTPException(status_code=400, detail="Categoria inválida.")
    if "url" in data and data["url"]:
        u = data["url"].strip()
        if not u.startswith(("http://", "https://")):
            u = f"https://{u}"
        data["url"] = u

    data["updated_at"] = datetime.now().isoformat(timespec="seconds")
    set_clause = ", ".join(f"{k} = ?" for k in data.keys())

    with db_session() as conn:
        exists = conn.execute("SELECT id FROM study_materials WHERE id = ?", (material_id,)).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail="Material não encontrado.")
        conn.execute(f"UPDATE study_materials SET {set_clause} WHERE id = ?", (*data.values(), material_id))
        row = conn.execute("SELECT * FROM study_materials WHERE id = ?", (material_id,)).fetchone()
    return serialize_material(row)


@router.delete("/materials/{material_id}")
def delete_material(material_id: int) -> dict:
    """Delete a material from SQLite and remove its local PDF file if present."""
    with db_session() as conn:
        row = conn.execute("SELECT * FROM study_materials WHERE id = ?", (material_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Material não encontrado.")
        file_name = row["file_name"]
        conn.execute("DELETE FROM study_materials WHERE id = ?", (material_id,))

    if file_name:
        pdf_path = get_materials_dir() / file_name
        if pdf_path.exists() and pdf_path.is_file():
            pdf_path.unlink()
    return {"deleted": True, "id": material_id}


@router.post("/materials/upload")
async def upload_material_pdf(
    file: UploadFile = File(...),
    material_id: int | None = Form(default=None),
    title: str = Form(default=""),
    pillar: str = Form(default="pos_grad"),
    category: str = Form(default="fisica_pos"),
    subtheme: str = Form(default=""),
    how_to_use: str = Form(default=""),
    where_to_use: str = Form(default=""),
) -> dict:
    """Upload a local PDF file (validated via extension + %PDF- magic header) and store metadata."""
    orig_name = Path(file.filename or "material.pdf").name
    if not orig_name.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Apenas arquivos .pdf são aceitos.")

    content = await file.read()
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="O arquivo PDF está vazio.")
    if len(content) > MAX_PDF_BYTES:
        raise HTTPException(status_code=400, detail="PDF excede o limite de 100 MB.")
    if not content[:8].lstrip().startswith(b"%PDF-"):
        raise HTTPException(status_code=400, detail="Arquivo inválido: cabeçalho %PDF- não encontrado.")

    materials_dir = get_materials_dir()
    safe_stem = re.sub(r"[^a-zA-Z0-9_-]+", "_", Path(orig_name).stem).strip("_")[:48] or "documento"
    stored_name = f"{uuid.uuid4().hex[:10]}_{safe_stem}.pdf"
    dest_path = materials_dir / stored_name
    dest_path.write_bytes(content)

    now = datetime.now().isoformat(timespec="seconds")

    with db_session() as conn:
        if material_id is not None:
            existing = conn.execute("SELECT * FROM study_materials WHERE id = ?", (material_id,)).fetchone()
            if not existing:
                dest_path.unlink(missing_ok=True)
                raise HTTPException(status_code=404, detail="Card de material não encontrado.")
            old_file = existing["file_name"]
            new_title = title.strip() or existing["title"]
            conn.execute(
                """
                UPDATE study_materials
                SET kind = 'pdf', title = ?, file_name = ?, original_name = ?, updated_at = ?
                WHERE id = ?
                """,
                (new_title, stored_name, orig_name, now, material_id),
            )
            if old_file:
                (materials_dir / old_file).unlink(missing_ok=True)
            row = conn.execute("SELECT * FROM study_materials WHERE id = ?", (material_id,)).fetchone()
        else:
            if pillar not in PILLARS:
                dest_path.unlink(missing_ok=True)
                raise HTTPException(status_code=400, detail="Pilar inválido.")
            if category not in MATERIAL_CATEGORIES:
                dest_path.unlink(missing_ok=True)
                raise HTTPException(status_code=400, detail="Categoria inválida.")
            final_title = title.strip() or Path(orig_name).stem.replace("_", " ").replace("-", " ")
            cur = conn.execute(
                """
                INSERT INTO study_materials (
                    slug, title, pillar, category, subtheme, kind, url,
                    file_name, original_name, how_to_use, where_to_use,
                    last_page, quick_note, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, 'pdf', '', ?, ?, ?, ?, 1, '', ?, ?)
                """,
                (
                    f"pdf-{uuid.uuid4().hex[:10]}",
                    final_title,
                    pillar,
                    category,
                    subtheme.strip() or "PDF Local",
                    stored_name,
                    orig_name,
                    how_to_use.strip() or "Ler em blocos curtos de 20-30 min e anotar a página onde parou.",
                    where_to_use.strip() or "Vincular ao bloco do dia na aba Hoje.",
                    now,
                    now,
                ),
            )
            row = conn.execute("SELECT * FROM study_materials WHERE id = ?", (cur.lastrowid,)).fetchone()

    return serialize_material(row)


@router.get("/materials/{material_id}/file")
def serve_material_pdf(material_id: int):
    """Serve an uploaded local PDF inline for the embedded viewer."""
    with db_session() as conn:
        row = conn.execute("SELECT * FROM study_materials WHERE id = ?", (material_id,)).fetchone()
    if not row or not row["file_name"]:
        raise HTTPException(status_code=404, detail="Arquivo PDF não encontrado para este material.")

    pdf_path = (get_materials_dir() / row["file_name"]).resolve()
    root_dir = get_materials_dir().resolve()
    if root_dir not in pdf_path.parents or not pdf_path.exists():
        raise HTTPException(status_code=404, detail="Arquivo PDF ausente no disco.")

    safe_download = (row["original_name"] or row["file_name"]).replace('"', "")
    return FileResponse(
        path=str(pdf_path),
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="{safe_download}"'},
    )


@router.post("/materials/reader")
def extract_reader_article(payload: ReaderExtractRequest) -> dict:
    """Fetch and clean article paragraphs for distraction-free Reading Mode (with graceful fallback)."""
    url = _validate_public_http_url(payload.url)
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    }

    try:
        with httpx.Client(follow_redirects=True, timeout=10.0, headers=headers) as client:
            resp = client.get(url)
    except httpx.HTTPError as exc:
        return {
            "url": url,
            "title": "",
            "blocked": True,
            "message": f"Não foi possível conectar ao site ({type(exc).__name__}). Use 'Abrir no navegador' ou cole o texto abaixo.",
            "blocks": [],
            "word_count": 0,
            "estimated_minutes": 0,
        }

    if resp.status_code in (401, 403, 429) or resp.status_code >= 400:
        return {
            "url": str(resp.url),
            "title": "",
            "blocked": True,
            "message": f"O site bloqueou leitura automática (HTTP {resp.status_code}). Use 'Abrir no navegador' ou cole o texto manualmente.",
            "blocks": [],
            "word_count": 0,
            "estimated_minutes": 0,
        }

    parser = _ArticleHTMLParser()
    parser.feed(resp.text)
    parser.close()

    blocks = parser.blocks[:120]
    word_count = sum(len(b["text"].split()) for b in blocks)
    if word_count < 15:
        return {
            "url": str(resp.url),
            "title": parser.title,
            "blocked": True,
            "message": "Página carregada por JavaScript ou sem texto extraível. Use 'Abrir no navegador' ou cole o texto no Modo Leitura.",
            "blocks": blocks,
            "word_count": word_count,
            "estimated_minutes": 0,
        }

    return {
        "url": str(resp.url),
        "title": parser.title or str(resp.url),
        "blocked": False,
        "message": "",
        "blocks": blocks,
        "word_count": word_count,
        "estimated_minutes": max(1, round(word_count / 180)),
    }
