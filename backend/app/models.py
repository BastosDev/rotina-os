"""Pydantic schemas for Rotina OS API."""

from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field


class ToggleTaskRequest(BaseModel):
    file_path: str
    line_number: int = Field(..., ge=1)
    expected_text: str
    checked: bool


class InboxCaptureRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=500)
    tag: Optional[str] = Field(default=None, max_length=40)


class MicrostepCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=240)


class MicrostepUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=240)
    done: Optional[bool] = None


class BlockCreate(BaseModel):
    date: str
    title: str = Field(..., min_length=1, max_length=300)
    pillar: str = "pos_grad"
    block_group: str = "Foco Profundo"
    estimated_minutes: int = Field(default=30, ge=5, le=480)
    energy_level: Literal["low", "medium", "high"] = "medium"
    is_essential: bool = False
    is_deep_study: bool = True
    execution_hint: str = ""
    md_file_path: Optional[str] = None
    md_line_number: Optional[int] = None
    md_task_text: Optional[str] = None
    microsteps: list[str] = Field(default_factory=list)
    material_ids: list[int] = Field(default_factory=list)


class BlockUpdate(BaseModel):
    date: Optional[str] = None
    title: Optional[str] = Field(default=None, min_length=1, max_length=300)
    pillar: Optional[str] = None
    block_group: Optional[str] = None
    estimated_minutes: Optional[int] = Field(default=None, ge=5, le=480)
    energy_level: Optional[Literal["low", "medium", "high"]] = None
    is_essential: Optional[bool] = None
    is_deep_study: Optional[bool] = None
    execution_hint: Optional[str] = None
    status: Optional[Literal["todo", "done", "backlog"]] = None
    position: Optional[int] = None


class BlockMaterialLink(BaseModel):
    material_id: int


class MaterialCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    pillar: str = "idiomas"
    category: str = "ingles"
    subtheme: str = ""
    kind: Literal["link", "pdf", "placeholder"] = "link"
    url: Optional[str] = None
    how_to_use: str = ""
    where_to_use: str = ""
    quick_note: str = ""


class MaterialUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    pillar: Optional[str] = None
    category: Optional[str] = None
    subtheme: Optional[str] = None
    url: Optional[str] = None
    how_to_use: Optional[str] = None
    where_to_use: Optional[str] = None
    last_page: Optional[int] = Field(default=None, ge=1, le=20000)
    quick_note: Optional[str] = None


class ReaderExtractRequest(BaseModel):
    url: str = Field(..., min_length=4, max_length=2048)


class HabitCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)
    pillar: str = "idiomas"
    estimated_minutes: int = Field(default=15, ge=1, le=240)


class HabitToggleRequest(BaseModel):
    habit_id: int
    date: str


class SeedWeekRequest(BaseModel):
    date: str
    mode: Literal["day", "week"] = "day"
    overwrite: bool = False


class CarryoverActionItem(BaseModel):
    block_id: int
    action: Literal["move_today", "spread_week", "backlog", "done"]


class CarryoverResolveRequest(BaseModel):
    today_date: str
    actions: list[CarryoverActionItem]


class CloseDayPendingAction(BaseModel):
    block_id: int
    action: Literal["move_tomorrow", "backlog", "keep"]


class CloseDayRequest(BaseModel):
    date: str
    worked_well: str = ""
    blocked_by: str = ""
    energy_rating: int = Field(default=3, ge=1, le=5)
    pending_actions: list[CloseDayPendingAction] = Field(default_factory=list)


class FocusSessionCreate(BaseModel):
    block_id: Optional[int] = None
    date: str
    pillar: str = "pos_grad"
    planned_minutes: int = Field(default=25, ge=1, le=240)
    actual_minutes: int = Field(..., ge=1, le=300)
    mode: str = "pomodoro"
    notes: str = ""


class GradProfileUpdate(BaseModel):
    current_cr: Optional[float] = Field(default=None, ge=0.0, le=10.0)
    target_cr: Optional[float] = Field(default=None, ge=0.0, le=10.0)
    reserve_brl: Optional[float] = Field(default=None, ge=0.0)
    target_reserve_brl: Optional[float] = Field(default=None, ge=0.0)
    current_det_score: Optional[int] = Field(default=None, ge=10, le=160)
    target_det_score: Optional[int] = Field(default=None, ge=10, le=160)
    current_toefl_band: Optional[float] = Field(default=None, ge=1.0, le=6.0)
    target_toefl_band: Optional[float] = Field(default=None, ge=1.0, le=6.0)
    selected_track: Optional[str] = None
    second_language: Optional[str] = None
    ic_status: Optional[str] = None
    cp_club_status: Optional[str] = None
    lectures_count: Optional[int] = Field(default=None, ge=0)
    scientific_projects_count: Optional[int] = Field(default=None, ge=0)
    recommendation_letters_count: Optional[int] = Field(default=None, ge=0, le=10)
    graduation_target: Optional[str] = None


class MilestoneCreate(BaseModel):
    horizon: Literal["curto", "medio", "longo"]
    quarter: str
    title: str = Field(..., min_length=1, max_length=200)
    category: str = "pos_grad"
    due_date: Optional[str] = None
    notes: str = ""


class MilestoneUpdate(BaseModel):
    status: Optional[Literal["pending", "in_progress", "done"]] = None
    title: Optional[str] = None
    due_date: Optional[str] = None
    notes: Optional[str] = None


class ScholarshipUpdate(BaseModel):
    status: Optional[Literal["observando", "elegivel", "preparando", "aplicada", "aprovada"]] = None
    notes: Optional[str] = None


class SettingsUpdate(BaseModel):
    operation_mode: Optional[Literal["normal", "provas_ifba", "estagio_ativo"]] = None
    daily_deep_limit_minutes: Optional[int] = Field(default=None, ge=30, le=600)
    pomodoro_work_minutes: Optional[int] = Field(default=None, ge=5, le=120)
    pomodoro_break_minutes: Optional[int] = Field(default=None, ge=1, le=60)


class WeeklyReviewUpdate(BaseModel):
    week_start: str
    priorities: list[str] = Field(default_factory=list, max_length=5)
    notes: str = ""
