"""Markdown-first parser and atomic write-back engine for Rotina OS."""

from __future__ import annotations

import hashlib
import os
import re
import tempfile
from datetime import datetime
from pathlib import Path
from typing import Any

from .config import IGNORED_DIRS, INBOX_REL_PATH, PILLARS

CHECKBOX_RE = re.compile(r"^([ \t]*)([*-]) \[([ xX])\] (.*)$")
HEADING_RE = re.compile(r"^(#{1,4})\s+(.*)$")
TITLE_RE = re.compile(r"^#\s+(.+)$", re.MULTILINE)


class MarkdownConflictError(ValueError):
    """Raised when the target markdown line no longer matches expected content."""


def _safe_resolve_md(md_root: Path, rel_path: str) -> Path:
    """Resolve a relative markdown path strictly inside md_root."""
    norm = rel_path.replace("\\", "/").lstrip("/")
    candidate = (md_root / norm).resolve()
    root_resolved = md_root.resolve()
    if root_resolved != candidate and root_resolved not in candidate.parents:
        raise PermissionError("Acesso fora do diretório de roadmaps não permitido.")
    if candidate.suffix.lower() != ".md":
        raise ValueError("Apenas arquivos .md são permitidos.")
    return candidate


def _file_sort_key(rel_path: str) -> tuple[int, str]:
    """Keep Todo Dia first, then 1xPorSem, 1x por mês, root, and others."""
    lower = rel_path.lower()
    if lower.startswith("todo dia/"):
        return (0 if "inbox" not in lower else 1, lower)
    if lower.startswith("1xporsem/"):
        return (2, lower)
    if lower.startswith("1x por mês/") or lower.startswith("1x por mes/"):
        return (3, lower)
    if "/" not in lower:
        return (4, lower)
    return (5, lower)


def classify_pillar(rel_path: str, section_path: list[str], text: str) -> str:
    """Map a markdown task to one of the 5 strategic pillars (or 'inbox')."""
    low_path = rel_path.lower()
    joined = f"{' '.join(section_path)} {text}".lower()

    if "inbox.md" in low_path:
        if any(k in joined for k in ("sql", "pandas", "estágio", "estagio", "blip", "etl", "dados")):
            return "estagio_dados"
        if any(k in joined for k in ("ifba", "suap", "cr", "disciplina", "prova", "clube")):
            return "faculdade_ifba"
        if any(k in joined for k in ("inglês", "ingles", "toefl", "det", "japonês", "japones", "anki")):
            return "idiomas"
        if any(k in joined for k in ("treino", "academia", "cardio", "sono", "água")):
            return "saude_treino"
        return "pos_grad"

    if "saude_e_treino" in low_path:
        return "saude_treino"
    if "roadmap_dados" in low_path:
        return "estagio_dados"
    if "ifba_semestre" in low_path:
        return "faculdade_ifba"
    if "f_sica_computacional" in low_path or "guia_de_trilhas" in low_path:
        return "pos_grad"
    if "ingl_s" in low_path or "japon_s" in low_path:
        return "idiomas"

    # Cross-cutting tactical plan: classify by keywords/section
    if any(
        k in joined
        for k in (
            "inglês",
            "ingles",
            "toefl",
            "det",
            "ielts",
            "japonês",
            "japones",
            "segunda língua",
            "idiomas",
        )
    ):
        return "idiomas"
    if any(
        k in joined
        for k in (
            "estágio",
            "estagio",
            "blip",
            "sql",
            "pandas",
            "postgresql",
            "candidatura",
            "currículo",
            "curriculo",
            "linkedin",
            "fundo de liberdade",
        )
    ):
        return "estagio_dados"
    if any(
        k in joined
        for k in (
            "suap",
            "matrícula",
            "matricula",
            "carga horária",
            "carga horaria",
            "clube de programação",
            "clube de cp",
            "palestra",
            "minicurso",
            "disciplina",
            "cr >",
            "cr $\\ge",
            "cr ",
        )
    ):
        return "faculdade_ifba"
    if any(k in joined for k in ("treino", "academia", "cardio", "sono", "saúde", "saude")):
        return "saude_treino"
    return "pos_grad"


def infer_file_pillar(rel_path: str, tasks: list[dict[str, Any]]) -> str:
    """Return primary pillar for a markdown file."""
    low = rel_path.lower()
    if "inbox.md" in low:
        return "pos_grad"
    if "saude_e_treino" in low:
        return "saude_treino"
    if "roadmap_dados" in low:
        return "estagio_dados"
    if "ifba_semestre" in low:
        return "faculdade_ifba"
    if "f_sica_computacional" in low or "guia_de_trilhas" in low:
        return "pos_grad"
    if "ingl_s" in low or "japon_s" in low:
        return "idiomas"
    if tasks:
        counts: dict[str, int] = {}
        for t in tasks:
            counts[t["pillar"]] = counts.get(t["pillar"], 0) + 1
        return max(counts, key=lambda k: counts[k])
    return "pos_grad"


def _make_task_id(rel_path: str, line_number: int, text: str) -> str:
    digest = hashlib.sha1(f"{rel_path}:{line_number}:{text}".encode("utf-8")).hexdigest()[:12]
    return f"md_{digest}"


def parse_markdown_file(md_root: Path, file_path: Path) -> dict[str, Any]:
    """Parse one markdown file, extracting headings, hierarchical tasks, and math continuations."""
    rel_path = file_path.relative_to(md_root).as_posix()
    with open(file_path, "r", encoding="utf-8", newline="") as f:
        raw = f.read()

    title_match = TITLE_RE.search(raw)
    title = title_match.group(1).strip() if title_match else file_path.stem.replace("_", " ").title()

    lines = raw.splitlines()
    headings: dict[int, str] = {}
    tasks: list[dict[str, Any]] = []
    indent_stack: list[tuple[int, str]] = []
    in_code_fence = False

    idx = 0
    while idx < len(lines):
        line = lines[idx]
        stripped = line.strip()

        if stripped.startswith("```"):
            in_code_fence = not in_code_fence
            idx += 1
            continue
        if in_code_fence:
            idx += 1
            continue

        h_match = HEADING_RE.match(line)
        if h_match:
            level = len(h_match.group(1))
            h_text = h_match.group(2).strip()
            headings[level] = h_text
            for k in list(headings.keys()):
                if k > level:
                    del headings[k]
            indent_stack.clear()
            idx += 1
            continue

        c_match = CHECKBOX_RE.match(line)
        if c_match:
            indent_str, bullet, mark, text = c_match.groups()
            indent_len = len(indent_str.replace("\t", "  "))
            checked = mark.lower() == "x"
            line_number = idx + 1
            section_path = [headings[k] for k in sorted(headings.keys()) if k >= 2]
            if not section_path and 1 in headings:
                section_path = [headings[1]]

            while indent_stack and indent_stack[-1][0] >= indent_len:
                indent_stack.pop()
            parent_id = indent_stack[-1][1] if indent_stack else None

            # Gather immediate display-math / continuation lines attached to this task
            extra_lines: list[str] = []
            look = idx + 1
            while look < len(lines):
                nxt = lines[look]
                nxt_s = nxt.strip()
                if not nxt_s:
                    break
                if CHECKBOX_RE.match(nxt) or HEADING_RE.match(nxt):
                    break
                if nxt_s.startswith("$$") or (extra_lines and not nxt_s.startswith("* ") and not nxt_s.startswith("- ")):
                    extra_lines.append(nxt_s)
                    look += 1
                    continue
                break

            task_id = _make_task_id(rel_path, line_number, text.strip())
            pillar = classify_pillar(rel_path, section_path, text)
            display_text = text.strip() if not extra_lines else f"{text.strip()}\n" + "\n".join(extra_lines)

            task = {
                "id": task_id,
                "file_path": rel_path,
                "file_title": title,
                "line_number": line_number,
                "bullet": bullet,
                "indent_level": indent_len,
                "parent_id": parent_id,
                "checked": checked,
                "text": text.strip(),
                "display_text": display_text,
                "section_path": section_path,
                "section_label": " › ".join(section_path) if section_path else title,
                "pillar": pillar,
            }
            tasks.append(task)
            indent_stack.append((indent_len, task_id))
            idx = look
            continue

        idx += 1

    total = len(tasks)
    completed = sum(1 for t in tasks if t["checked"])
    folder = rel_path.split("/")[0] if "/" in rel_path else "Raiz"
    file_pillar = infer_file_pillar(rel_path, tasks)

    return {
        "file_path": rel_path,
        "folder": folder,
        "title": title,
        "primary_pillar": file_pillar,
        "is_inbox": rel_path.lower() == INBOX_REL_PATH.lower(),
        "total_tasks": total,
        "completed_tasks": completed,
        "progress_pct": round((completed / total) * 100, 1) if total > 0 else 0.0,
        "tasks": tasks,
        "raw_content": raw,
    }


def scan_all_markdown(md_root: Path) -> list[dict[str, Any]]:
    """Discover and parse all markdown roadmaps under md_root."""
    if not md_root.exists():
        return []

    found_paths: list[Path] = []
    for root, dirs, files in os.walk(md_root):
        dirs[:] = [d for d in dirs if d not in IGNORED_DIRS and not d.startswith(".")]
        for fname in files:
            if fname.lower().endswith(".md"):
                found_paths.append(Path(root) / fname)

    parsed = [parse_markdown_file(md_root, p) for p in found_paths]
    parsed.sort(key=lambda item: _file_sort_key(item["file_path"]))
    return parsed


def compute_pillar_md_stats(files: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """Aggregate checkbox completion counts per strategic pillar across all .md files."""
    stats: dict[str, dict[str, Any]] = {
        pid: {
            "pillar": pid,
            "label": meta["label"],
            "color": meta["color"],
            "total": 0,
            "completed": 0,
            "pct": 0.0,
        }
        for pid, meta in PILLARS.items()
    }
    for f in files:
        if f.get("is_inbox"):
            continue
        for t in f["tasks"]:
            pid = t["pillar"]
            if pid not in stats:
                pid = "pos_grad"
            stats[pid]["total"] += 1
            if t["checked"]:
                stats[pid]["completed"] += 1
    for pid, s in stats.items():
        s["pct"] = round((s["completed"] / s["total"]) * 100, 1) if s["total"] > 0 else 0.0
    return stats


def _atomic_write_text(target: Path, content: str) -> None:
    """Atomically write UTF-8 text preserving exact newlines."""
    target.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_path = tempfile.mkstemp(prefix=".rotina_tmp_", suffix=".md", dir=str(target.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="") as tmp_file:
            tmp_file.write(content)
        os.replace(tmp_path, target)
    except Exception:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)
        raise


def toggle_checkbox(
    md_root: Path,
    rel_path: str,
    line_number: int,
    expected_text: str,
    checked: bool,
) -> dict[str, Any]:
    """Safely toggle a single markdown checkbox in place, preserving EOL, bullet, and formatting."""
    target = _safe_resolve_md(md_root, rel_path)
    if not target.exists():
        raise FileNotFoundError(f"Arquivo não encontrado: {rel_path}")

    with open(target, "r", encoding="utf-8", newline="") as f:
        raw = f.read()

    lines = raw.splitlines(keepends=True)
    expected_clean = expected_text.strip()

    def _split_eol(line_with_eol: str) -> tuple[str, str]:
        if line_with_eol.endswith("\r\n"):
            return line_with_eol[:-2], "\r\n"
        if line_with_eol.endswith("\n"):
            return line_with_eol[:-1], "\n"
        return line_with_eol, ""

    target_idx: int | None = None
    if 1 <= line_number <= len(lines):
        body, _ = _split_eol(lines[line_number - 1])
        m = CHECKBOX_RE.match(body)
        if m and m.group(4).strip() == expected_clean:
            target_idx = line_number - 1

    # Fallback if user edited lines above in Obsidian/VS Code: only accept unique exact match
    if target_idx is None:
        matches: list[int] = []
        for i, l in enumerate(lines):
            body, _ = _split_eol(l)
            m = CHECKBOX_RE.match(body)
            if m and m.group(4).strip() == expected_clean:
                matches.append(i)
        if len(matches) == 1:
            target_idx = matches[0]
        else:
            raise MarkdownConflictError(
                f"A tarefa na linha {line_number} de '{rel_path}' mudou ou está duplicada. Recarregue os roadmaps."
            )

    body, eol = _split_eol(lines[target_idx])
    m = CHECKBOX_RE.match(body)
    assert m is not None
    indent, bullet, _old_mark, rest = m.groups()
    new_mark = "x" if checked else " "
    lines[target_idx] = f"{indent}{bullet} [{new_mark}] {rest}{eol}"

    _atomic_write_text(target, "".join(lines))
    updated_file = parse_markdown_file(md_root, target)
    updated_task = next(
        (t for t in updated_file["tasks"] if t["line_number"] == target_idx + 1),
        None,
    )
    return {
        "file_path": rel_path,
        "line_number": target_idx + 1,
        "checked": checked,
        "task": updated_task,
        "file_stats": {
            "total_tasks": updated_file["total_tasks"],
            "completed_tasks": updated_file["completed_tasks"],
            "progress_pct": updated_file["progress_pct"],
        },
    }


def append_inbox_item(md_root: Path, text: str, tag: str | None = None) -> dict[str, Any]:
    """Append a Brain Dump item to Todo Dia/inbox.md in <=3s with zero friction."""
    target = _safe_resolve_md(md_root, INBOX_REL_PATH)
    if not target.exists():
        initial = (
            "# Brain Dump — Caixa de Despejo Rápida\n\n"
            "Use este arquivo (ou o atalho rápido no **Rotina OS**) para despejar ideias e tarefas soltas.\n\n"
            "## Pendentes para Triagem\n"
        )
        _atomic_write_text(target, initial)

    with open(target, "r", encoding="utf-8", newline="") as f:
        raw = f.read()

    eol = "\r\n" if "\r\n" in raw else "\n"
    stamp = datetime.now().strftime("%Y-%m-%d %H:%M")
    clean_text = " ".join(text.strip().splitlines())
    tag_part = f" [#{tag.strip().lstrip('#')}]" if tag and tag.strip() else ""
    new_line = f"- [ ] {clean_text}{tag_part} *(capturado em {stamp})*"

    if raw and not raw.endswith(("\n", "\r")):
        raw_out = f"{raw}{eol}{new_line}{eol}"
    else:
        raw_out = f"{raw}{new_line}{eol}"

    _atomic_write_text(target, raw_out)
    parsed = parse_markdown_file(md_root, target)
    return parsed["tasks"][-1]
