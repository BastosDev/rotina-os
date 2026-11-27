import React, { useState } from "react";
import { CheckCircle2, Moon, X } from "lucide-react";
import type { DailyBlock } from "../types";

interface CloseDayModalProps {
  dateStr: string;
  blocks: DailyBlock[];
  focusedMinutes: number;
  onClose: () => void;
  onSubmit: (payload: {
    date: string;
    worked_well: string;
    blocked_by: string;
    energy_rating: number;
    pending_actions: { block_id: number; action: "move_tomorrow" | "backlog" | "keep" }[];
  }) => Promise<void>;
}

export const CloseDayModal: React.FC<CloseDayModalProps> = ({
  dateStr,
  blocks,
  focusedMinutes,
  onClose,
  onSubmit,
}) => {
  const doneCount = blocks.filter((b) => b.status === "done").length;
  const pending = blocks.filter((b) => b.status === "todo");
  const rate = blocks.length > 0 ? Math.round((doneCount / blocks.length) * 100) : 0;

  const [workedWell, setWorkedWell] = useState("");
  const [blockedBy, setBlockedBy] = useState("");
  const [energy, setEnergy] = useState(4);
  const [actions, setActions] = useState<Record<number, "move_tomorrow" | "backlog" | "keep">>(() => {
    const init: Record<number, "move_tomorrow" | "backlog" | "keep"> = {};
    pending.forEach((b) => {
      init[b.id] = "move_tomorrow";
    });
    return init;
  });
  const [submitting, setSubmitting] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onSubmit({
        date: dateStr,
        worked_well: workedWell,
        blocked_by: blockedBy,
        energy_rating: energy,
        pending_actions: pending.map((b) => ({
          block_id: b.id,
          action: actions[b.id] ?? "move_tomorrow",
        })),
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <form
        onSubmit={(e) => void handleSave(e)}
        className="flex max-h-[88vh] w-full max-w-xl flex-col rounded-2xl border border-zinc-800 bg-[#111114] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Moon className="h-4 w-4 text-indigo-400" />
            <div>
              <h2 className="text-base font-semibold text-zinc-100">Fechar Dia ({dateStr})</h2>
              <p className="text-xs text-zinc-400">Encerramento leve: celebre o avanço e limpe a mente.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Summary */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
              <div className="text-[11px] text-zinc-500">Conclusão</div>
              <div className="mt-1 font-mono text-xl font-semibold text-zinc-100">{rate}%</div>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
              <div className="text-[11px] text-zinc-500">Blocos feitos</div>
              <div className="mt-1 font-mono text-xl font-semibold text-zinc-100">
                {doneCount}/{blocks.length}
              </div>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
              <div className="text-[11px] text-zinc-500">Foco real</div>
              <div className="mt-1 font-mono text-xl font-semibold text-indigo-300">
                {focusedMinutes}m
              </div>
            </div>
          </div>

          {/* Pending resolution */}
          {pending.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                O que ficou pendente hoje ({pending.length})
              </h3>
              <div className="space-y-2">
                {pending.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800/80 bg-zinc-900/40 px-3 py-2"
                  >
                    <span className="truncate text-xs text-zinc-200">{b.title}</span>
                    <select
                      value={actions[b.id] ?? "move_tomorrow"}
                      onChange={(e) =>
                        setActions((prev) => ({
                          ...prev,
                          [b.id]: e.target.value as "move_tomorrow" | "backlog" | "keep",
                        }))
                      }
                      className="rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-200"
                    >
                      <option value="move_tomorrow">Mover p/ Amanhã</option>
                      <option value="backlog">Ir p/ Backlog</option>
                      <option value="keep">Manter aqui</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 2-line quick log */}
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">
                O que funcionou hoje? (1 linha)
              </label>
              <input
                type="text"
                value={workedWell}
                onChange={(e) => setWorkedWell(e.target.value)}
                placeholder="Ex.: Modo Só Agora destravou o estudo de SQL..."
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">
                O que travou ou drenou energia? (1 linha)
              </label>
              <input
                type="text"
                value={blockedBy}
                onChange={(e) => setBlockedBy(e.target.value)}
                placeholder="Ex.: Celular durante intervalo ou bloco longo demais..."
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Energia do dia: {energy}/5
              </label>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setEnergy(n)}
                    className={`flex-1 rounded-lg border py-1.5 text-xs font-medium ${
                      energy === n
                        ? "border-indigo-500/60 bg-indigo-500/20 text-indigo-200"
                        : "border-zinc-800 bg-zinc-900 text-zinc-400"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-zinc-800 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-800 px-3.5 py-1.5 text-xs font-medium text-zinc-400"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-400 disabled:opacity-60"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {submitting ? "Salvando..." : "Confirmar Fechamento"}
          </button>
        </div>
      </form>
    </div>
  );
};
