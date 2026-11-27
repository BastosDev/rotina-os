import type {
  AppSettings,
  DailyBlock,
  GradMilestone,
  GradProfile,
  GradScholarship,
  MaterialCategory,
  MdFile,
  MdTask,
  OperationMode,
  PillarDashboard,
  ReaderArticleResponse,
  StudyMaterial,
  TodayResponse,
  WeekResponse,
  WeeklyAnalyticsResponse,
} from "../types";

async function req<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    let msg = `Erro HTTP ${res.status}`;
    try {
      const body = await res.json();
      if (body?.detail) msg = body.detail;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getSettings: () => req<{ settings: AppSettings; operation_modes: OperationMode[] }>("/api/settings"),
  updateSettings: (payload: Partial<AppSettings>) =>
    req<{ settings: AppSettings; operation_modes: OperationMode[] }>("/api/settings", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  getToday: (dateStr: string) => req<TodayResponse>(`/api/today?date=${encodeURIComponent(dateStr)}`),
  getWeek: (start?: string) =>
    req<WeekResponse>(start ? `/api/week?start=${encodeURIComponent(start)}` : "/api/week"),
  seedWeek: (dateStr: string, mode: "day" | "week", overwrite = false) =>
    req<{ inserted: number }>("/api/week/seed", {
      method: "POST",
      body: JSON.stringify({ date: dateStr, mode, overwrite }),
    }),

  createBlock: (payload: {
    date: string;
    title: string;
    pillar: string;
    block_group?: string;
    estimated_minutes?: number;
    energy_level?: "low" | "medium" | "high";
    is_essential?: boolean;
    is_deep_study?: boolean;
    execution_hint?: string;
    md_file_path?: string | null;
    md_line_number?: number | null;
    md_task_text?: string | null;
    microsteps?: string[];
    material_ids?: number[];
  }) =>
    req<DailyBlock>("/api/blocks", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateBlock: (
    blockId: number,
    payload: Partial<{
      date: string;
      title: string;
      pillar: string;
      block_group: string;
      estimated_minutes: number;
      energy_level: "low" | "medium" | "high";
      is_essential: boolean;
      is_deep_study: boolean;
      execution_hint: string;
      status: "todo" | "done" | "backlog";
      position: number;
    }>
  ) =>
    req<{ block: DailyBlock; md_synced: boolean }>(`/api/blocks/${blockId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteBlock: (blockId: number) =>
    req<{ deleted: boolean }>(`/api/blocks/${blockId}`, { method: "DELETE" }),

  attachBlockMaterial: (blockId: number, materialId: number) =>
    req<DailyBlock>(`/api/blocks/${blockId}/materials`, {
      method: "POST",
      body: JSON.stringify({ material_id: materialId }),
    }),

  detachBlockMaterial: (blockId: number, materialId: number) =>
    req<{ detached: boolean; block: DailyBlock | null }>(
      `/api/blocks/${blockId}/materials/${materialId}`,
      { method: "DELETE" }
    ),

  getMaterials: (params?: { category?: string; pillar?: string; kind?: string; q?: string }) => {
    const qs = new URLSearchParams();
    if (params?.category) qs.set("category", params.category);
    if (params?.pillar) qs.set("pillar", params.pillar);
    if (params?.kind) qs.set("kind", params.kind);
    if (params?.q) qs.set("q", params.q);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return req<{ categories: MaterialCategory[]; materials: StudyMaterial[] }>(
      `/api/materials${suffix}`
    );
  },

  createMaterial: (payload: {
    title: string;
    pillar: string;
    category: string;
    subtheme?: string;
    kind: "link" | "pdf" | "placeholder";
    url?: string;
    how_to_use?: string;
    where_to_use?: string;
    quick_note?: string;
  }) =>
    req<StudyMaterial>("/api/materials", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateMaterial: (
    materialId: number,
    payload: Partial<{
      title: string;
      pillar: string;
      category: string;
      subtheme: string;
      url: string;
      how_to_use: string;
      where_to_use: string;
      last_page: number;
      quick_note: string;
    }>
  ) =>
    req<StudyMaterial>(`/api/materials/${materialId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteMaterial: (materialId: number) =>
    req<{ deleted: boolean }>(`/api/materials/${materialId}`, { method: "DELETE" }),

  uploadMaterialPdf: async (formData: FormData): Promise<StudyMaterial> => {
    const res = await fetch("/api/materials/upload", {
      method: "POST",
      body: formData,
    });
    if (!res.ok) {
      let msg = `Erro HTTP ${res.status}`;
      try {
        const body = await res.json();
        if (body?.detail) msg = body.detail;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    return res.json() as Promise<StudyMaterial>;
  },

  extractReaderArticle: (url: string) =>
    req<ReaderArticleResponse>("/api/materials/reader", {
      method: "POST",
      body: JSON.stringify({ url }),
    }),

  addMicrostep: (blockId: number, title: string) =>
    req<{ id: number; block_id: number; title: string; done: boolean; position: number }>(
      `/api/blocks/${blockId}/microsteps`,
      {
        method: "POST",
        body: JSON.stringify({ title }),
      }
    ),

  updateMicrostep: (stepId: number, payload: { title?: string; done?: boolean }) =>
    req<{ id: number; block_id: number; title: string; done: boolean; position: number }>(
      `/api/microsteps/${stepId}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      }
    ),

  deleteMicrostep: (stepId: number) =>
    req<{ deleted: boolean }>(`/api/microsteps/${stepId}`, { method: "DELETE" }),

  toggleHabit: (habitId: number, dateStr: string) =>
    req<{ habit_id: number; date: string; done: boolean }>("/api/habits/toggle", {
      method: "POST",
      body: JSON.stringify({ habit_id: habitId, date: dateStr }),
    }),

  resolveCarryover: (
    todayDate: string,
    actions: { block_id: number; action: "move_today" | "spread_week" | "backlog" | "done" }[]
  ) =>
    req<{ resolved: number }>("/api/carryover/resolve", {
      method: "POST",
      body: JSON.stringify({ today_date: todayDate, actions }),
    }),

  closeDay: (payload: {
    date: string;
    worked_well: string;
    blocked_by: string;
    energy_rating: number;
    pending_actions: { block_id: number; action: "move_tomorrow" | "backlog" | "keep" }[];
  }) =>
    req<{
      date: string;
      total_blocks: number;
      completed_blocks: number;
      completion_rate: number;
      focused_minutes: number;
      moved_tomorrow: number;
      moved_backlog: number;
    }>("/api/today/close", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getRoadmaps: () =>
    req<{
      md_root: string;
      summary: { total_files: number; total_tasks: number; completed_tasks: number; progress_pct: number };
      pillar_stats: { pillar: string; label: string; color: string; total: number; completed: number; pct: number }[];
      files: MdFile[];
    }>("/api/roadmaps"),

  searchRoadmapTasks: (params: { pillar?: string; status?: string; q?: string }) => {
    const qs = new URLSearchParams();
    if (params.pillar) qs.set("pillar", params.pillar);
    if (params.status) qs.set("status", params.status);
    if (params.q) qs.set("q", params.q);
    return req<{ count: number; tasks: MdTask[] }>(`/api/roadmaps/tasks?${qs.toString()}`);
  },

  toggleRoadmapTask: (payload: {
    file_path: string;
    line_number: number;
    expected_text: string;
    checked: boolean;
  }) =>
    req<{ file_path: string; line_number: number; checked: boolean }>("/api/roadmaps/toggle", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  captureInbox: (text: string, tag?: string) =>
    req<{ saved: boolean; task: MdTask }>("/api/inbox", {
      method: "POST",
      body: JSON.stringify({ text, tag: tag || null }),
    }),

  logFocusSession: (payload: {
    block_id?: number | null;
    date: string;
    pillar: string;
    planned_minutes: number;
    actual_minutes: number;
    mode?: string;
    notes?: string;
  }) =>
    req("/api/timer/sessions", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getGradPlan: () =>
    req<{
      pillars: PillarDashboard[];
      profile: GradProfile;
      milestones: GradMilestone[];
      scholarships: GradScholarship[];
      tracks: { id: string; name: string; summary: string; scholarships: string }[];
    }>("/api/grad-plan"),

  updateGradProfile: (payload: Partial<GradProfile>) =>
    req<GradProfile>("/api/grad-plan/profile", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  updateMilestone: (id: number, payload: Partial<GradMilestone>) =>
    req<GradMilestone>(`/api/grad-plan/milestones/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  updateScholarship: (id: number, payload: Partial<GradScholarship>) =>
    req<GradScholarship>(`/api/grad-plan/scholarships/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  getWeeklyAnalytics: (endDate?: string) =>
    req<WeeklyAnalyticsResponse>(
      endDate ? `/api/analytics/weekly?end_date=${encodeURIComponent(endDate)}` : "/api/analytics/weekly"
    ),

  saveWeeklyReview: (payload: { week_start: string; priorities: string[]; notes: string }) =>
    req("/api/analytics/weekly-review", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
};
