export type PillarId =
  | "estagio_dados"
  | "faculdade_ifba"
  | "pos_grad"
  | "idiomas"
  | "saude_treino";

export interface PillarMeta {
  id: PillarId;
  label: string;
  short: string;
  color: string;
  description: string;
}

export interface OperationMode {
  id: "normal" | "provas_ifba" | "estagio_ativo";
  label: string;
  limit_minutes: number;
}

export interface AppSettings {
  operation_mode: "normal" | "provas_ifba" | "estagio_ativo";
  daily_deep_limit_minutes: number;
  pomodoro_work_minutes: number;
  pomodoro_break_minutes: number;
}

export interface MdTask {
  id: string;
  file_path: string;
  file_title: string;
  line_number: number;
  bullet: string;
  indent_level: number;
  parent_id: string | null;
  checked: boolean;
  text: string;
  display_text: string;
  section_path: string[];
  section_label: string;
  pillar: PillarId;
}

export interface MdFile {
  file_path: string;
  folder: string;
  title: string;
  primary_pillar: PillarId;
  is_inbox: boolean;
  total_tasks: number;
  completed_tasks: number;
  progress_pct: number;
  tasks: MdTask[];
  raw_content: string;
}

export interface Microstep {
  id: number;
  block_id: number;
  title: string;
  done: boolean;
  position: number;
}

export interface StudyMaterial {
  id: number;
  slug: string | null;
  title: string;
  pillar: PillarId;
  category: string;
  subtheme: string;
  kind: "link" | "pdf" | "placeholder";
  url: string | null;
  file_name: string | null;
  original_name: string | null;
  file_url: string | null;
  how_to_use: string;
  where_to_use: string;
  last_page: number;
  quick_note: string;
  created_at: string;
  updated_at: string;
}

export interface MaterialCategory {
  id: string;
  label: string;
  pillar: PillarId;
}

export interface ReaderArticleResponse {
  url: string;
  title: string;
  blocked: boolean;
  message: string;
  blocks: { type: string; text: string }[];
  word_count: number;
  estimated_minutes: number;
}

export interface DailyBlock {
  id: number;
  date: string;
  title: string;
  pillar: PillarId;
  block_group: string;
  estimated_minutes: number;
  energy_level: "low" | "medium" | "high";
  is_essential: boolean;
  is_deep_study: boolean;
  execution_hint: string;
  status: "todo" | "done" | "backlog";
  position: number;
  md_file_path: string | null;
  md_line_number: number | null;
  md_task_text: string | null;
  microsteps: Microstep[];
  materials: StudyMaterial[];
}

export interface DailyHabit {
  id: number;
  title: string;
  pillar: PillarId;
  estimated_minutes: number;
  done: boolean;
}

export interface LoadMetrics {
  planned_deep_minutes: number;
  planned_total_minutes: number;
  limit_minutes: number;
  load_pct: number;
  load_state: "ok" | "warning" | "overloaded";
  total_blocks: number;
  completed_blocks: number;
}

export interface GradMilestone {
  id: number;
  horizon: "curto" | "medio" | "longo";
  quarter: string;
  title: string;
  category: string;
  due_date: string | null;
  status: "pending" | "in_progress" | "done";
  notes: string;
}

export interface GradScholarship {
  id: number;
  priority: number;
  name: string;
  country: string;
  funding_summary: string;
  critical_requirement: string;
  target_tracks: string;
  status: "observando" | "elegivel" | "preparando" | "aplicada" | "aprovada";
  notes: string;
}

export interface GradProfile {
  current_cr: number;
  target_cr: number;
  reserve_brl: number;
  target_reserve_brl: number;
  current_det_score: number | null;
  target_det_score: number;
  current_toefl_band: number | null;
  target_toefl_band: number;
  selected_track: string;
  second_language: string;
  ic_status: string;
  cp_club_status: string;
  lectures_count: number;
  scientific_projects_count: number;
  recommendation_letters_count: number;
  graduation_target: string;
}

export interface PillarDashboard {
  id: PillarId;
  label: string;
  short: string;
  color: string;
  description: string;
  md_total: number;
  md_completed: number;
  md_pct: number;
  focused_minutes_7d: number;
  weekly_blocks_total: number;
  weekly_blocks_done: number;
  weekly_adherence_pct: number;
}

export interface TodayResponse {
  date: string;
  settings: AppSettings;
  operation_modes: OperationMode[];
  pillars: Record<PillarId, PillarMeta>;
  blocks: DailyBlock[];
  habits: DailyHabit[];
  load: LoadMetrics;
  focused_minutes: number;
  carryover_items: DailyBlock[];
  backlog_items: DailyBlock[];
  deadlines: GradMilestone[];
  daily_review: {
    date: string;
    worked_well: string;
    blocked_by: string;
    completion_rate: number;
    energy_rating: number;
  } | null;
}

export interface WeekDay {
  date: string;
  weekday_index: number;
  weekday_name: string;
  blocks: DailyBlock[];
  load: LoadMetrics;
}

export interface WeekResponse {
  week_start: string;
  week_end: string;
  limit_minutes: number;
  days: WeekDay[];
}

export interface WeeklyAnalyticsResponse {
  range: { start: string; end: string };
  summary: {
    total_planned_minutes: number;
    total_focused_minutes: number;
    total_blocks: number;
    completed_blocks: number;
    completion_rate: number;
  };
  daily_series: {
    date: string;
    label: string;
    planned_minutes: number;
    realized_minutes: number;
    completed_blocks: number;
    total_blocks: number;
  }[];
  pillar_breakdown: {
    id: PillarId;
    label: string;
    color: string;
    planned_minutes: number;
    focused_minutes: number;
    completed_blocks: number;
    total_blocks: number;
    habit_hits: number;
  }[];
  alerts: {
    pillar: PillarId;
    label: string;
    severity: string;
    message: string;
  }[];
  recent_daily_reviews: {
    date: string;
    total_blocks: number;
    completed_blocks: number;
    completion_rate: number;
    planned_minutes: number;
    focused_minutes: number;
    worked_well: string;
    blocked_by: string;
    energy_rating: number;
  }[];
  weekly_review: {
    week_start: string;
    priorities: string[];
    notes: string;
    updated_at: string | null;
  };
}
