import React, { useState } from "react";
import { CalendarDays, Sparkles, X } from "lucide-react";
import type { DailyBlock } from "../types";
import { PillarBadge } from "./PillarBadge";

interface CarryoverModalProps {
  items: DailyBlock[];
  onClose: () => void;
  onResolve: (
    actions: { block_id: number; action: "move_today" | "spread_week" | "backlog" | "done" }[]
  ) => Promise<void>;
}

export const CarryoverModal: React.FC<CarryoverModalProps> = ({
  items,
  onClose,
  onResolve,
}) => {
  const [choices, setChoices] = useState<
    Record<number, "move_today" | "spread_week" | "backlog" | "done">
  >(() => {
    const init: Record<number, "move_today" | "spread_week" | "backlog" | "done"> = {};
    items.forEach((b) => {
      init[b.id] = "spread_week";
    });
    return init;
  });
  const [saving, setSaving] = useState(false);

  const setAll = (act: "move_today" | "spread_week" | "backlog") => {
    const next: Record<number, "move_today" | "spread_week" | "backlog" | "done"> = {};
    items.forEach((b) => {
      next[b.id] = act;
    });
    setChoices(next);
  };

  const handleConfirm = async () => {
    setSaving(true);
    try {
      await onResolve(items.map((b) => ({ block_id: b.id, action: choices[b.id] ?? "spread_week" })));
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border border-zinc-800 bg-[#111114] shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-4 w-4 text-indigo-400" />
            <div>
              <h2 className="text-base font-semibold text-zinc-100">Reentrada Sem Culpa</h2>
              <p className="text-xs text-zinc-400">
                Dias acontecem. Escolha com calma onde encaixar o que ficou de ontem.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-zinc-800/70 px-5 py-2.5 text-xs">
          <span className="text-zinc-500">Aplicar a todos:</span>
          <button
            type="button"
            onClick={() => setAll("spread_week")}
            className="rounded-md bg-indigo-500/15 px-2.5 py-1 text-indigo-300 hover:bg-indigo-500/25"
          >
            Distribuir na Semana (dias mais leves)
          </button>
          <button
            type="button"
            onClick={() => setAll("move_today")}
            className="rounded-md bg-zinc-800 px-2.5 py-1 text-zinc-300 hover:bg-zinc-700"
          >
            Trazer para Hoje
          </button>
          <button
            type="button"
            onClick={() => setAll("backlog")}
            className="rounded-md bg-zinc-900 px-2.5 py-1 text-zinc-400 hover:bg-zinc-800"
          >
            Devolver ao Backlog
          </button>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto p-5">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-col gap-2 rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <PillarBadge pillar={item.pillar} compact />
                  <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                    <CalendarDays className="h-3 w-3" /> {item.date} · {item.estimated_minutes}m
                  </span>
                </div>
                <p className="text-sm text-zinc-200">{item.title}</p>
              </div>
              <select
                value={choices[item.id] ?? "spread_week"}
                onChange={(e) =>
                  setChoices((prev) => ({
                    ...prev,
                    [item.id]: e.target.value as "move_today" | "spread_week" | "backlog" | "done",
                  }))
                }
                className="shrink-0 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200"
              >
                <option value="spread_week">Distribuir na semana</option>
                <option value="move_today">Mover para hoje</option>
                <option value="backlog">Devolver ao backlog</option>
                <option value="done">Já fiz (marcar feito)</option>
              </select>
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-2 border-t border-zinc-800 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-800 px-3.5 py-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-200"
          >
            Depois
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleConfirm()}
            className="rounded-lg bg-indigo-500 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-400 disabled:opacity-60"
          >
            {saving ? "Organizando..." : "Reorganizar Agora"}
          </button>
        </div>
      </div>
    </div>
  );
};
