import React, { useEffect, useState } from "react";
import { BookOpen, CheckSquare, FileText, Inbox, Plus, RefreshCw, Search } from "lucide-react";
import { api } from "../api/client";
import type { MdFile, MdTask } from "../types";
import { MathText } from "../components/MathText";
import { PillarBadge } from "../components/PillarBadge";

interface RoadmapsPageProps {
  todayDate: string;
  onToast: (msg: string) => void;
  refreshSignal: number;
}

export const RoadmapsPage: React.FC<RoadmapsPageProps> = ({
  todayDate,
  onToast,
  refreshSignal,
}) => {
  const [files, setFiles] = useState<MdFile[]>([]);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"checklist" | "raw">("checklist");
  const [statusFilter, setStatusFilter] = useState<"all" | "todo" | "done">("all");
  const [search, setSearch] = useState("");
  const [syncing, setSyncing] = useState(false);

  const loadRoadmaps = async () => {
    setSyncing(true);
    try {
      const res = await api.getRoadmaps();
      setFiles(res.files);
      if (!selectedPath && res.files.length > 0) {
        setSelectedPath(res.files[0].file_path);
      }
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    void loadRoadmaps();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshSignal]);

  const activeFile = files.find((f) => f.file_path === selectedPath) ?? files[0] ?? null;

  const handleToggleTask = async (task: MdTask) => {
    const nextChecked = !task.checked;
    // Optimistic instant feedback
    setFiles((prev) =>
      prev.map((f) => {
        if (f.file_path !== task.file_path) return f;
        const updatedTasks = f.tasks.map((t) =>
          t.id === task.id ? { ...t, checked: nextChecked } : t
        );
        const completed = updatedTasks.filter((t) => t.checked).length;
        return {
          ...f,
          tasks: updatedTasks,
          completed_tasks: completed,
          progress_pct: f.total_tasks ? Math.round((completed / f.total_tasks) * 1000) / 10 : 0,
        };
      })
    );

    try {
      await api.toggleRoadmapTask({
        file_path: task.file_path,
        line_number: task.line_number,
        expected_text: task.text,
        checked: nextChecked,
      });
      onToast(`Salvo no disco: ${task.file_path}`);
      await loadRoadmaps();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Conflito ao salvar .md");
      await loadRoadmaps();
    }
  };

  const handleSendToToday = async (task: MdTask) => {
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
    onToast("Adicionado ao plano de Hoje!");
  };

  const filteredTasks = (activeFile?.tasks ?? []).filter((t) => {
    if (statusFilter === "todo" && t.checked) return false;
    if (statusFilter === "done" && !t.checked) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return `${t.text} ${t.section_label}`.toLowerCase().includes(q);
    }
    return true;
  });

  // Group tasks by section_label preserving document order
  const sections: { label: string; items: MdTask[] }[] = [];
  filteredTasks.forEach((t) => {
    const last = sections[sections.length - 1];
    if (!last || last.label !== t.section_label) {
      sections.push({ label: t.section_label, items: [t] });
    } else {
      last.items.push(t);
    }
  });

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left file list */}
      <div className="space-y-2 lg:col-span-4">
        <div className="flex items-center justify-between rounded-xl border border-zinc-800/80 bg-[#111114] px-4 py-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Arquivos .md ({files.length})
          </span>
          <button
            type="button"
            onClick={() => void loadRoadmaps()}
            className="inline-flex items-center gap-1 rounded-md border border-zinc-800 px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800"
          >
            <RefreshCw className={`h-3 w-3 ${syncing ? "animate-spin" : ""}`} />
            Sincronizar
          </button>
        </div>

        <div className="space-y-1.5">
          {files.map((f) => {
            const selected = activeFile?.file_path === f.file_path;
            return (
              <button
                key={f.file_path}
                type="button"
                onClick={() => setSelectedPath(f.file_path)}
                className={`w-full rounded-xl border p-3.5 text-left transition ${
                  selected
                    ? "border-indigo-500/50 bg-[#15151c]"
                    : "border-zinc-800/80 bg-[#111114] hover:border-zinc-700"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500">
                    {f.is_inbox ? (
                      <Inbox className="h-3.5 w-3.5 text-indigo-400" />
                    ) : (
                      <FileText className="h-3.5 w-3.5 text-zinc-500" />
                    )}
                    {f.folder}
                  </span>
                  <span className="font-mono text-[11px] text-zinc-400">
                    {f.completed_tasks}/{f.total_tasks}
                  </span>
                </div>
                <p className="mt-1 line-clamp-1 text-sm font-medium text-zinc-100">{f.title}</p>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <PillarBadge pillar={f.primary_pillar} compact />
                  <div className="h-1.5 w-20 overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-indigo-500"
                      style={{ width: `${f.progress_pct}%` }}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right reader / checklist */}
      <div className="space-y-4 lg:col-span-8">
        {activeFile ? (
          <>
            <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <PillarBadge pillar={activeFile.primary_pillar} />
                    <span className="font-mono text-xs text-zinc-500">{activeFile.file_path}</span>
                  </div>
                  <h2 className="mt-2 text-lg font-semibold text-zinc-100">{activeFile.title}</h2>
                </div>
                <div className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 p-1">
                  <button
                    type="button"
                    onClick={() => setViewMode("checklist")}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs ${
                      viewMode === "checklist" ? "bg-zinc-800 text-zinc-100" : "text-zinc-400"
                    }`}
                  >
                    <CheckSquare className="h-3.5 w-3.5" />
                    Checklist
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("raw")}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs ${
                      viewMode === "raw" ? "bg-zinc-800 text-zinc-100" : "text-zinc-400"
                    }`}
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Documento
                  </button>
                </div>
              </div>

              {viewMode === "checklist" && (
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-zinc-800/80 pt-3">
                  <div className="relative flex-1">
                    <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-500" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Filtrar itens neste arquivo..."
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 py-1.5 pl-8 pr-3 text-xs text-zinc-200 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  {(["all", "todo", "done"] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs ${
                        statusFilter === st
                          ? "bg-indigo-500/20 text-indigo-200 ring-1 ring-indigo-500/40"
                          : "bg-zinc-900 text-zinc-400"
                      }`}
                    >
                      {st === "all" ? "Todos" : st === "todo" ? "Pendentes" : "Concluídos"}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {viewMode === "raw" ? (
              <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5">
                <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-zinc-300">
                  {activeFile.raw_content}
                </pre>
              </div>
            ) : sections.length === 0 ? (
              <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-8 text-center text-sm text-zinc-500">
                {activeFile.total_tasks === 0
                  ? "Este arquivo é um guia de referência sem checkboxes. Alterne para o modo Documento acima para ler."
                  : "Nenhuma tarefa encontrada com o filtro atual."}
              </div>
            ) : (
              <div className="space-y-4">
                {sections.map((sec) => (
                  <div
                    key={sec.label}
                    className="rounded-xl border border-zinc-800/80 bg-[#111114] p-4"
                  >
                    <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      {sec.label}
                    </h3>
                    <div className="space-y-2">
                      {sec.items.map((t) => (
                        <div
                          key={t.id}
                          style={{ marginLeft: `${Math.min(t.indent_level, 4) * 10}px` }}
                          className="flex items-start justify-between gap-3 rounded-lg border border-zinc-800/60 bg-zinc-900/40 px-3 py-2.5 transition hover:border-zinc-700"
                        >
                          <div className="flex min-w-0 flex-1 items-start gap-2.5">
                            <button
                              type="button"
                              onClick={() => void handleToggleTask(t)}
                              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] transition ${
                                t.checked
                                  ? "animate-check-pop border-emerald-500 bg-emerald-500 text-zinc-950"
                                  : "border-zinc-600 hover:border-indigo-400"
                              }`}
                            >
                              {t.checked && "✓"}
                            </button>
                            <div
                              className={`min-w-0 flex-1 text-sm leading-relaxed ${
                                t.checked ? "text-zinc-500 line-through" : "text-zinc-200"
                              }`}
                            >
                              <MathText text={t.display_text} />
                            </div>
                          </div>
                          {!t.checked && (
                            <button
                              type="button"
                              onClick={() => void handleSendToToday(t)}
                              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-300 hover:border-indigo-500/40 hover:text-indigo-300"
                            >
                              <Plus className="h-3 w-3" />
                              Hoje
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
};
