import React, { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, CalendarRange, ChevronLeft, ChevronRight, Plus, RefreshCw } from "lucide-react";
import { api } from "../api/client";
import type { DailyBlock, MdTask, WeekResponse } from "../types";
import { PILLAR_CONFIG } from "../components/PillarBadge";
import { TaskPickerModal } from "../components/TaskPickerModal";

interface WeekPageProps {
  todayDate: string;
  onStartFocusOnly: (block: DailyBlock) => void;
  onToast: (msg: string) => void;
  refreshSignal: number;
}

function shiftDate(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export const WeekPage: React.FC<WeekPageProps> = ({
  todayDate,
  onStartFocusOnly,
  onToast,
  refreshSignal,
}) => {
  const [anchorDate, setAnchorDate] = useState(todayDate);
  const [week, setWeek] = useState<WeekResponse | null>(null);
  const [pickerDate, setPickerDate] = useState<string | null>(null);
  const [draggingBlockId, setDraggingBlockId] = useState<number | null>(null);

  const loadWeek = async () => {
    const res = await api.getWeek(anchorDate);
    setWeek(res);
  };

  useEffect(() => {
    void loadWeek();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchorDate, refreshSignal]);

  const moveBlockToDate = async (blockId: number, targetDate: string) => {
    await api.updateBlock(blockId, { date: targetDate });
    onToast(`Bloco movido para ${targetDate}`);
    await loadWeek();
  };

  const toggleBlockDone = async (block: DailyBlock) => {
    const next = block.status === "done" ? "todo" : "done";
    const res = await api.updateBlock(block.id, { status: next });
    if (res.md_synced) onToast("Sincronizado com o .md!");
    await loadWeek();
  };

  const handleSeedWeek = async () => {
    const res = await api.seedWeek(anchorDate, "week", false);
    onToast(
      res.inserted > 0
        ? `${res.inserted} blocos carregados na semana`
        : "Dias da semana já possuem blocos"
    );
    await loadWeek();
  };

  const handlePickTask = async (task: MdTask, minutes: number, isEssential: boolean) => {
    if (!pickerDate) return;
    await api.createBlock({
      date: pickerDate,
      title: task.text,
      pillar: task.pillar,
      block_group: "Roadmaps .md",
      estimated_minutes: minutes,
      is_essential: isEssential,
      is_deep_study: task.pillar !== "saude_treino",
      md_file_path: task.file_path,
      md_line_number: task.line_number,
      md_task_text: task.text,
    });
    setPickerDate(null);
    onToast(`Agendado para ${pickerDate}`);
    await loadWeek();
  };

  if (!week) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-zinc-500">
        Carregando grade semanal...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-xl border border-zinc-800/80 bg-[#111114] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <CalendarRange className="h-4 w-4 text-indigo-400" />
          <div>
            <h2 className="text-base font-semibold text-zinc-100">Organização Semanal</h2>
            <p className="text-xs text-zinc-400">
              {week.week_start} até {week.week_end} · Arraste cards ou use ← / → para equilibrar a carga
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAnchorDate(shiftDate(anchorDate, -7))}
            className="rounded-lg border border-zinc-800 p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setAnchorDate(todayDate)}
            className="rounded-lg border border-zinc-800 px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800"
          >
            Semana Atual
          </button>
          <button
            type="button"
            onClick={() => setAnchorDate(shiftDate(anchorDate, 7))}
            className="rounded-lg border border-zinc-800 p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => void handleSeedWeek()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500/20 px-3 py-1.5 text-xs font-medium text-indigo-300 ring-1 ring-indigo-500/30 hover:bg-indigo-500/30"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Preencher grade vazia
          </button>
        </div>
      </div>

      {/* 7 Columns Mon-Sun */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-7">
        {week.days.map((day, idx) => {
          const isToday = day.date === todayDate;
          const loadBar =
            day.load.load_state === "overloaded"
              ? "bg-rose-500"
              : day.load.load_state === "warning"
              ? "bg-amber-400"
              : "bg-indigo-500";
          const prevDay = idx > 0 ? week.days[idx - 1].date : null;
          const nextDay = idx < 6 ? week.days[idx + 1].date : null;

          return (
            <div
              key={day.date}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (draggingBlockId !== null) {
                  void moveBlockToDate(draggingBlockId, day.date);
                  setDraggingBlockId(null);
                }
              }}
              className={`flex min-h-[420px] flex-col rounded-xl border p-3 transition ${
                isToday
                  ? "border-indigo-500/50 bg-[#13131a]"
                  : "border-zinc-800/80 bg-[#111114]"
              }`}
            >
              {/* Day header + Load Meter */}
              <div className="border-b border-zinc-800/80 pb-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-100">{day.weekday_name}</span>
                  <span className="font-mono text-[11px] text-zinc-500">{day.date.slice(5)}</span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className={`h-full rounded-full ${loadBar}`}
                    style={{ width: `${Math.min(100, day.load.load_pct)}%` }}
                  />
                </div>
                <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-zinc-500">
                  <span>
                    {day.load.planned_deep_minutes}/{day.load.limit_minutes}m
                  </span>
                  <span
                    className={
                      day.load.load_state === "overloaded"
                        ? "text-rose-400"
                        : day.load.load_state === "warning"
                        ? "text-amber-300"
                        : ""
                    }
                  >
                    {day.load.load_pct}%
                  </span>
                </div>
              </div>

              {/* Cards */}
              <div className="mt-2.5 flex-1 space-y-2">
                {day.blocks.map((block) => {
                  const cfg = PILLAR_CONFIG[block.pillar] ?? PILLAR_CONFIG.pos_grad;
                  const isDone = block.status === "done";
                  return (
                    <div
                      key={block.id}
                      draggable
                      onDragStart={() => setDraggingBlockId(block.id)}
                      className="group cursor-grab rounded-lg border border-zinc-800/80 bg-zinc-900/60 p-2.5 transition hover:border-zinc-700 active:cursor-grabbing"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="inline-flex items-center gap-1.5 text-[10px] text-zinc-400">
                          <span className={`h-1.5 w-1.5 rounded-full ${cfg.dotClass}`} />
                          {cfg.short}
                        </span>
                        <span className="font-mono text-[10px] text-zinc-400">
                          {block.estimated_minutes}m
                        </span>
                      </div>

                      <div className="mt-1.5 flex items-start gap-2">
                        <button
                          type="button"
                          onClick={() => void toggleBlockDone(block)}
                          className={`mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border text-[9px] ${
                            isDone
                              ? "animate-check-pop border-emerald-500 bg-emerald-500 text-zinc-950"
                              : "border-zinc-600"
                          }`}
                        >
                          {isDone && "✓"}
                        </button>
                        <p
                          className={`text-xs leading-snug ${
                            isDone ? "text-zinc-500 line-through" : "text-zinc-200"
                          }`}
                        >
                          {block.title}
                        </p>
                      </div>

                      <div className="mt-2 flex items-center justify-between opacity-75 group-hover:opacity-100">
                        <div className="flex items-center gap-1">
                          {prevDay && (
                            <button
                              type="button"
                              title="Mover 1 dia antes"
                              onClick={() => void moveBlockToDate(block.id, prevDay)}
                              className="rounded p-0.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
                            >
                              <ArrowLeft className="h-3 w-3" />
                            </button>
                          )}
                          {nextDay && (
                            <button
                              type="button"
                              title="Mover 1 dia depois"
                              onClick={() => void moveBlockToDate(block.id, nextDay)}
                              className="rounded p-0.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
                            >
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onStartFocusOnly(block)}
                          className="text-[10px] font-medium text-indigo-400 hover:text-indigo-300"
                        >
                          Só Agora
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setPickerDate(day.date)}
                className="mt-2.5 flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-zinc-800 py-1.5 text-[11px] text-zinc-500 transition hover:border-zinc-700 hover:text-zinc-300"
              >
                <Plus className="h-3 w-3" />
                Puxar .md
              </button>
            </div>
          );
        })}
      </div>

      {pickerDate && (
        <TaskPickerModal
          targetDate={pickerDate}
          onClose={() => setPickerDate(null)}
          onPickTask={handlePickTask}
        />
      )}
    </div>
  );
};
