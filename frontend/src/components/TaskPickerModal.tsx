import React, { useEffect, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import { api } from "../api/client";
import type { MdTask, PillarId } from "../types";
import { PILLAR_CONFIG, PillarBadge } from "./PillarBadge";

interface TaskPickerModalProps {
  targetDate: string;
  onClose: () => void;
  onPickTask: (task: MdTask, minutes: number, isEssential: boolean) => Promise<void>;
}

export const TaskPickerModal: React.FC<TaskPickerModalProps> = ({
  targetDate,
  onClose,
  onPickTask,
}) => {
  const [query, setQuery] = useState("");
  const [pillar, setPillar] = useState<string>("");
  const [tasks, setTasks] = useState<MdTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [minutes, setMinutes] = useState(30);
  const [isEssential, setIsEssential] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .searchRoadmapTasks({ pillar: pillar || undefined, status: "todo", q: query || undefined })
      .then((res) => {
        if (active) setTasks(res.tasks);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query, pillar]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-[84vh] w-full max-w-2xl flex-col rounded-2xl border border-zinc-800 bg-[#111114] shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-100">
              Puxar tarefa dos Roadmaps .md
            </h2>
            <p className="text-xs text-zinc-500">Agendando para {targetDate}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Filters */}
        <div className="space-y-3 border-b border-zinc-800/80 px-5 py-3">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
            <input
              autoFocus
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar em todos os .md (ex.: SQL, RK4, SUAP, Clube, DET)..."
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setPillar("")}
                className={`rounded-full px-2.5 py-1 text-xs ${
                  pillar === "" ? "bg-zinc-200 text-zinc-950" : "bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Todos
              </button>
              {(Object.keys(PILLAR_CONFIG) as PillarId[]).map((pid) => (
                <button
                  key={pid}
                  type="button"
                  onClick={() => setPillar(pid)}
                  className={`rounded-full px-2.5 py-1 text-xs ${
                    pillar === pid
                      ? "bg-indigo-500/25 text-indigo-200 ring-1 ring-indigo-500/50"
                      : "bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {PILLAR_CONFIG[pid].short}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <span>Tempo:</span>
              <select
                value={minutes}
                onChange={(e) => setMinutes(Number(e.target.value))}
                className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 text-xs text-zinc-200"
              >
                <option value={15}>15m</option>
                <option value={30}>30m</option>
                <option value={45}>45m</option>
                <option value={60}>1h</option>
                <option value={90}>1h30</option>
              </select>
              <label className="flex cursor-pointer items-center gap-1">
                <input
                  type="checkbox"
                  checked={isEssential}
                  onChange={(e) => setIsEssential(e.target.checked)}
                  className="rounded border-zinc-700 bg-zinc-900"
                />
                <span>Essencial</span>
              </label>
            </div>
          </div>
        </div>

        {/* Task List */}
        <div className="flex-1 space-y-2 overflow-y-auto p-4">
          {loading ? (
            <p className="py-8 text-center text-sm text-zinc-500">Carregando tarefas pendentes...</p>
          ) : tasks.length === 0 ? (
            <p className="py-8 text-center text-sm text-zinc-500">Nenhuma tarefa pendente encontrada.</p>
          ) : (
            tasks.slice(0, 80).map((t) => (
              <div
                key={t.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-3 transition hover:border-zinc-700"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <PillarBadge pillar={t.pillar} compact />
                    <span className="truncate text-[11px] text-zinc-500">
                      {t.file_path} · {t.section_label}
                    </span>
                  </div>
                  <p className="text-sm text-zinc-200">{t.text}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void onPickTask(t, minutes, isEssential)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-indigo-500/20 px-3 py-1.5 text-xs font-medium text-indigo-300 ring-1 ring-indigo-500/30 transition hover:bg-indigo-500/30"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Agendar
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
