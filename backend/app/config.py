"""Configuration and domain constants for Rotina OS."""

from __future__ import annotations

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[2]  # rotina-os/
DEFAULT_MD_ROOT = Path(__file__).resolve().parents[3]  # workspace root containing .md files
DEFAULT_DB_PATH = BASE_DIR / "data" / "rotina_os.db"
DEFAULT_MATERIALS_DIR = BASE_DIR / "data" / "materiais"

INBOX_REL_PATH = "Todo Dia/inbox.md"

IGNORED_DIRS = {
    "rotina-os",
    ".git",
    ".venv",
    "venv",
    "node_modules",
    "__pycache__",
    ".pytest_cache",
    "dist",
    "build",
}

PILLARS: dict[str, dict[str, str]] = {
    "estagio_dados": {
        "id": "estagio_dados",
        "label": "Estágio & Dados",
        "short": "Dados",
        "color": "#10b981",
        "description": "SQL, Python, Pandas, ETL, portfólio GitHub e candidaturas.",
    },
    "faculdade_ifba": {
        "id": "faculdade_ifba",
        "label": "Faculdade (IFBA)",
        "short": "IFBA",
        "color": "#f59e0b",
        "description": "CR >= 8,0, disciplinas, carga horária, Clube de CP e palestras.",
    },
    "pos_grad": {
        "id": "pos_grad",
        "label": "Plano Pós-Grad",
        "short": "Pós-Grad",
        "color": "#6366f1",
        "description": "Física Computacional, IC, TCC, simulações, bolsas e candidaturas 2028.",
    },
    "idiomas": {
        "id": "idiomas",
        "label": "Idiomas (EN/JP)",
        "short": "Idiomas",
        "color": "#a855f7",
        "description": "Inglês C1 (TOEFL iBT / DET) e Japonês (Modo Hobby N5/N4).",
    },
    "saude_treino": {
        "id": "saude_treino",
        "label": "Saúde & Treino",
        "short": "Saúde",
        "color": "#f43f5e",
        "description": "Musculação, cardio, sono e hidratação para regulação de foco.",
    },
}

MATERIAL_CATEGORIES: dict[str, dict[str, str]] = {
    "ingles": {
        "id": "ingles",
        "label": "Idiomas — Inglês",
        "pillar": "idiomas",
    },
    "japones": {
        "id": "japones",
        "label": "Idiomas — Japonês",
        "pillar": "idiomas",
    },
    "estagio_dados": {
        "id": "estagio_dados",
        "label": "Estágio & Dados",
        "pillar": "estagio_dados",
    },
    "fisica_pos": {
        "id": "fisica_pos",
        "label": "Física Computacional / Pós-Grad",
        "pillar": "pos_grad",
    },
    "ifba": {
        "id": "ifba",
        "label": "IFBA & Programação Competitiva",
        "pillar": "faculdade_ifba",
    },
    "saude_treino": {
        "id": "saude_treino",
        "label": "Saúde & Treino",
        "pillar": "saude_treino",
    },
}

OPERATION_MODES: dict[str, dict[str, int | str]] = {
    "normal": {
        "id": "normal",
        "label": "Semestre Normal (3h30)",
        "limit_minutes": 210,
    },
    "provas_ifba": {
        "id": "provas_ifba",
        "label": "Provas IFBA (2h00)",
        "limit_minutes": 120,
    },
    "estagio_ativo": {
        "id": "estagio_ativo",
        "label": "Com Estágio (2h30)",
        "limit_minutes": 150,
    },
}


def get_md_root() -> Path:
    """Return the root directory containing user markdown files."""
    env_val = os.environ.get("ROTINA_MD_ROOT")
    return Path(env_val).resolve() if env_val else DEFAULT_MD_ROOT


def get_db_path() -> Path:
    """Return the SQLite database path."""
    env_val = os.environ.get("ROTINA_DB_PATH")
    return Path(env_val).resolve() if env_val else DEFAULT_DB_PATH


def get_materials_dir() -> Path:
    """Return the local storage directory for uploaded PDF study materials."""
    env_val = os.environ.get("ROTINA_MATERIALS_DIR")
    path = Path(env_val).resolve() if env_val else DEFAULT_MATERIALS_DIR
    path.mkdir(parents=True, exist_ok=True)
    return path
