import React, { useEffect, useState } from "react";
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  CalendarRange,
  FileCode2,
  GraduationCap,
  Inbox,
  Search,
} from "lucide-react";
import { api } from "./api/client";
import type { AppSettings, DailyBlock, MdTask, OperationMode, StudyMaterial } from "./types";
import { CommandPalette, type TabKey } from "./components/CommandPalette";
import { FocusModeOverlay } from "./components/FocusModeOverlay";
import { MaterialViewerModal } from "./components/MaterialViewerModal";
import { TodayPage } from "./pages/TodayPage";
import { WeekPage } from "./pages/WeekPage";
import { RoadmapsPage } from "./pages/RoadmapsPage";
import { MaterialsPage } from "./pages/MaterialsPage";
import { GradPlanPage } from "./pages/GradPlanPage";
import { MetricsPage } from "./pages/MetricsPage";

function localIsoToday(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function App() {
  const [tab, setTab] = useState<TabKey>("today");
  const [todayDate, setTodayDate] = useState<string>(localIsoToday);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [modes, setModes] = useState<OperationMode[]>([]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [focusBlock, setFocusBlock] = useState<DailyBlock | null>(null);
  const [viewingMaterial, setViewingMaterial] = useState<StudyMaterial | null>(null);
  const [brainDumpText, setBrainDumpText] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [refreshSignal, setRefreshSignal] = useState(0);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  useEffect(() => {
    api.getSettings().then((res) => {
      setSettings(res.settings);
      setModes(res.operation_modes);
    });
  }, []);

  // Global keyboard shortcuts: Ctrl+K and 1..5 tab switching
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (e.key === "1") setTab("today");
      if (e.key === "2") setTab("week");
      if (e.key === "3") setTab("roadmaps");
      if (e.key === "4") setTab("materials");
      if (e.key === "5") setTab("grad");
      if (e.key === "6") setTab("metrics");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleBrainDump = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brainDumpText.trim()) return;
    await api.captureInbox(brainDumpText.trim());
    setBrainDumpText("");
    showToast("Despejado em Todo Dia/inbox.md");
    setRefreshSignal((s) => s + 1);
  };

  const handleChangeMode = async (modeId: OperationMode["id"]) => {
    const res = await api.updateSettings({ operation_mode: modeId });
    setSettings(res.settings);
    showToast(`Modo alterado: ${res.operation_modes.find((m) => m.id === modeId)?.label ?? modeId}`);
    setRefreshSignal((s) => s + 1);
  };

  const handleScheduleFromPalette = async (task: MdTask) => {
    await api.createBlock({
      date: todayDate,
      title: task.text,
      pillar: task.pillar,
      block_group: "Roadmaps .md",
      estimated_minutes: 30,
      is_deep_study: task.pillar !== "saude_treino",
      md_file_path: task.file_path,
      md_line_number: task.line_number,
      md_task_text: task.text,
    });
    showToast("Tarefa adicionada em Hoje!");
    setRefreshSignal((s) => s + 1);
  };

  const navItems: { key: TabKey; label: string; shortcut: string; icon: React.ReactNode }[] = [
    { key: "today", label: "Hoje", shortcut: "1", icon: <CalendarDays className="h-4 w-4" /> },
    { key: "week", label: "Semana", shortcut: "2", icon: <CalendarRange className="h-4 w-4" /> },
    { key: "roadmaps", label: "Roadmaps .md", shortcut: "3", icon: <FileCode2 className="h-4 w-4" /> },
    { key: "materials", label: "Materiais", shortcut: "4", icon: <BookOpen className="h-4 w-4" /> },
    { key: "grad", label: "Plano Pós-Grad", shortcut: "5", icon: <GraduationCap className="h-4 w-4" /> },
    { key: "metrics", label: "Métricas", shortcut: "6", icon: <BarChart3 className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100">
      {/* Top Bar with Instant Brain Dump */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-[#09090b]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/20 font-mono text-xs font-bold text-indigo-300 ring-1 ring-indigo-500/40">
              RO
            </div>
            <div>
              <div className="text-sm font-semibold leading-none text-zinc-100">Rotina OS</div>
              <div className="mt-0.5 text-[11px] text-zinc-500">Foco: Pós-Graduação 2028+</div>
            </div>
          </div>

          {/* 3-second Brain Dump Input */}
          <form onSubmit={(e) => void handleBrainDump(e)} className="order-3 w-full sm:order-2 sm:max-w-md">
            <div className="relative flex items-center">
              <Inbox className="absolute left-3 h-3.5 w-3.5 text-zinc-500" />
              <input
                type="text"
                value={brainDumpText}
                onChange={(e) => setBrainDumpText(e.target.value)}
                placeholder="Brain Dump (3s): despeje ideia rápida em inbox.md + Enter..."
                className="w-full rounded-lg border border-zinc-800 bg-[#111114] py-1.5 pl-8 pr-3 text-xs text-zinc-200 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </form>

          {/* Operation Mode & Ctrl+K */}
          <div className="order-2 flex items-center gap-2 sm:order-3">
            {settings && (
              <select
                value={settings.operation_mode}
                onChange={(e) => void handleChangeMode(e.target.value as OperationMode["id"])}
                className="rounded-lg border border-zinc-800 bg-[#111114] px-2.5 py-1.5 text-xs text-zinc-300 focus:border-indigo-500 focus:outline-none"
              >
                {modes.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-[#111114] px-2.5 py-1.5 text-xs text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Buscar</span>
              <kbd className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px]">Ctrl+K</kbd>
            </button>
          </div>
        </div>
      </header>

      {/* Main Layout */}
      <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row">
        {/* Sidebar Navigation */}
        <nav className="flex shrink-0 gap-1.5 overflow-x-auto lg:w-52 lg:flex-col">
          {navItems.map((item) => {
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`flex shrink-0 items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-medium transition ${
                  active
                    ? "bg-indigo-500/15 text-indigo-200 ring-1 ring-indigo-500/35"
                    : "text-zinc-400 hover:bg-[#111114] hover:text-zinc-200"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  {item.label}
                </span>
                <kbd className="hidden rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 lg:inline">
                  {item.shortcut}
                </kbd>
              </button>
            );
          })}
        </nav>

        {/* Active View */}
        <main className="min-w-0 flex-1">
          {tab === "today" && (
            <TodayPage
              todayDate={todayDate}
              onChangeDate={setTodayDate}
              onStartFocusOnly={(b) => setFocusBlock(b)}
              onOpenMaterial={(m) => setViewingMaterial(m)}
              onToast={showToast}
              refreshSignal={refreshSignal}
            />
          )}
          {tab === "week" && (
            <WeekPage
              todayDate={todayDate}
              onStartFocusOnly={(b) => setFocusBlock(b)}
              onToast={showToast}
              refreshSignal={refreshSignal}
            />
          )}
          {tab === "roadmaps" && (
            <RoadmapsPage
              todayDate={todayDate}
              onToast={showToast}
              refreshSignal={refreshSignal}
            />
          )}
          {tab === "materials" && (
            <MaterialsPage
              onOpenMaterial={(m) => setViewingMaterial(m)}
              onToast={showToast}
              refreshSignal={refreshSignal}
            />
          )}
          {tab === "grad" && (
            <GradPlanPage onToast={showToast} refreshSignal={refreshSignal} />
          )}
          {tab === "metrics" && (
            <MetricsPage
              todayDate={todayDate}
              onToast={showToast}
              refreshSignal={refreshSignal}
            />
          )}
        </main>
      </div>

      {/* Focus Only ("Só Agora") Full-screen Overlay */}
      {focusBlock && (
        <FocusModeOverlay
          block={focusBlock}
          todayDate={todayDate}
          onClose={() => {
            setFocusBlock(null);
            setRefreshSignal((s) => s + 1);
          }}
          onOpenMaterial={(m) => setViewingMaterial(m)}
          onToggleBlockDone={async (b) => {
            await api.updateBlock(b.id, { status: b.status === "done" ? "todo" : "done" });
            showToast("Tarefa concluída no modo Só Agora!");
            setRefreshSignal((s) => s + 1);
          }}
          onToggleMicrostep={async (stepId, done) => {
            const updated = await api.updateMicrostep(stepId, { done });
            setFocusBlock((curr) =>
              curr
                ? {
                    ...curr,
                    microsteps: curr.microsteps.map((s) => (s.id === stepId ? updated : s)),
                  }
                : null
            );
          }}
          onAddMicrostep={async (blockId, title) => {
            const created = await api.addMicrostep(blockId, title);
            setFocusBlock((curr) =>
              curr ? { ...curr, microsteps: [...curr.microsteps, created] } : null
            );
          }}
          onLogSession={async (payload) => {
            await api.logFocusSession(payload);
            setRefreshSignal((s) => s + 1);
          }}
          onCaptureInbox={async (text) => {
            await api.captureInbox(text);
            setRefreshSignal((s) => s + 1);
          }}
        />
      )}

      {/* Embedded PDF / Smart Reader Material Viewer */}
      {viewingMaterial && (
        <MaterialViewerModal
          material={viewingMaterial}
          onClose={() => setViewingMaterial(null)}
          onUpdated={(updated) => {
            setViewingMaterial(updated);
            setFocusBlock((curr) =>
              curr
                ? {
                    ...curr,
                    materials: curr.materials.map((m) => (m.id === updated.id ? updated : m)),
                  }
                : null
            );
            setRefreshSignal((s) => s + 1);
          }}
          onToast={showToast}
        />
      )}

      {/* Command Palette Ctrl+K */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNavigate={setTab}
        onScheduleTaskToday={handleScheduleFromPalette}
        onCaptureInbox={async (text) => {
          await api.captureInbox(text);
          showToast("Salvo em inbox.md");
          setRefreshSignal((s) => s + 1);
        }}
      />

      {/* Subtle Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl border border-zinc-700 bg-[#18181f] px-4 py-2.5 text-xs font-medium text-zinc-100 shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
