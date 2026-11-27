import React, { useEffect, useState } from "react";
import { ArrowRight, Inbox, Plus, Search, X } from "lucide-react";
import { api } from "../api/client";
import type { MdTask } from "../types";
import { PillarBadge } from "./PillarBadge";

export type TabKey = "today" | "week" | "roadmaps" | "materials" | "grad" | "metrics";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (tab: TabKey) => void;
  onScheduleTaskToday: (task: MdTask) => Promise<void>;
  onCaptureInbox: (text: string) => Promise<void>;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  onNavigate,
  onScheduleTaskToday,
  onCaptureInbox,
}) => {
  const [query, setQuery] = useState("");
  const [tasks, setTasks] = useState<MdTask[]>([]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    api.searchRoadmapTasks({ status: "todo" }).then((res) => setTasks(res.tasks));
  }, [open]);

  if (!open) return null;

  const qLow = query.trim().toLowerCase();
  const filtered = qLow
    ? tasks.filter((t) =>
        `${t.text} ${t.section_label} ${t.file_title}`.toLowerCase().includes(qLow)
      )
    : tasks.slice(0, 10);

  const navOptions: { key: TabKey; label: string; shortcut: string }[] = [
    { key: "today", label: "Ir para Hoje", shortcut: "1" },
    { key: "week", label: "Ir para Semana (Seg–Dom)", shortcut: "2" },
    { key: "roadmaps", label: "Ir para Roadmaps .md", shortcut: "3" },
    { key: "materials", label: "Ir para Materiais / Biblioteca", shortcut: "4" },
    { key: "grad", label: "Ir para Plano Pós-Grad", shortcut: "5" },
    { key: "metrics", label: "Ir para Métricas & Revisão", shortcut: "6" },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 pt-[12vh] backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-zinc-800 bg-[#111114] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-zinc-800 px-4 py-3">
          <Search className="h-4 w-4 text-zinc-500" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar tarefa .md, navegar ou digitar para despejar em inbox.md..."
            className="flex-1 bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
          />
          <button type="button" onClick={onClose} className="text-zinc-500 hover:text-zinc-300">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] divide-y divide-zinc-800/70 overflow-y-auto">
          {query.trim().length > 1 && (
            <button
              type="button"
              onClick={async () => {
                await onCaptureInbox(query.trim());
                onClose();
              }}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-sm text-indigo-300 hover:bg-indigo-500/10"
            >
              <span className="flex items-center gap-2">
                <Inbox className="h-4 w-4" />
                Despejar em <code className="text-xs">inbox.md</code>: “{query.trim()}”
              </span>
              <span className="text-xs text-indigo-400">Enter / Clique</span>
            </button>
          )}

          {!qLow && (
            <div className="p-2">
              <div className="px-2 py-1 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                Navegação rápida
              </div>
              {navOptions.map((n) => (
                <button
                  key={n.key}
                  type="button"
                  onClick={() => {
                    onNavigate(n.key);
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm text-zinc-300 hover:bg-zinc-800/70"
                >
                  <span className="flex items-center gap-2">
                    <ArrowRight className="h-3.5 w-3.5 text-zinc-500" />
                    {n.label}
                  </span>
                  <kbd className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[11px] text-zinc-400">
                    {n.shortcut}
                  </kbd>
                </button>
              ))}
            </div>
          )}

          <div className="p-2">
            <div className="px-2 py-1 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Tarefas pendentes nos Roadmaps ({filtered.length})
            </div>
            {filtered.slice(0, 15).map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 hover:bg-zinc-800/60"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <PillarBadge pillar={t.pillar} compact />
                    <span className="truncate text-[11px] text-zinc-500">{t.file_path}</span>
                  </div>
                  <p className="truncate text-sm text-zinc-200">{t.text}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await onScheduleTaskToday(t);
                    onClose();
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-zinc-800 px-2.5 py-1 text-xs text-zinc-200 hover:bg-indigo-500 hover:text-white"
                >
                  <Plus className="h-3 w-3" />
                  Hoje
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
