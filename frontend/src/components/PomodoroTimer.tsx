import React, { useEffect, useState } from "react";
import { Check, Pause, Play, RotateCcw, Timer } from "lucide-react";
import type { DailyBlock } from "../types";
import { PillarBadge } from "./PillarBadge";

interface PomodoroTimerProps {
  activeBlock: DailyBlock | null;
  todayDate: string;
  onLogSession: (payload: {
    block_id?: number | null;
    date: string;
    pillar: string;
    planned_minutes: number;
    actual_minutes: number;
    mode: string;
  }) => Promise<void>;
}

const PRESETS = [15, 25, 45, 50];

export const PomodoroTimer: React.FC<PomodoroTimerProps> = ({
  activeBlock,
  todayDate,
  onLogSession,
}) => {
  const [durationMin, setDurationMin] = useState<number>(25);
  const [secondsLeft, setSecondsLeft] = useState<number>(25 * 60);
  const [running, setRunning] = useState<boolean>(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const totalSeconds = durationMin * 60;
  const elapsedSeconds = Math.max(0, totalSeconds - secondsLeft);
  const progressPct = totalSeconds > 0 ? Math.min(100, (elapsedSeconds / totalSeconds) * 100) : 0;

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          void handleComplete(durationMin);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, durationMin, activeBlock?.id]);

  // Keyboard shortcut: Space toggles timer when not typing in an input
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || tag === "button") return;
      e.preventDefault();
      setRunning((r) => !r);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleSelectPreset = (mins: number) => {
    setRunning(false);
    setDurationMin(mins);
    setSecondsLeft(mins * 60);
  };

  const handleComplete = async (minutesToLog: number) => {
    const logged = Math.max(1, minutesToLog);
    await onLogSession({
      block_id: activeBlock?.id ?? null,
      date: todayDate,
      pillar: activeBlock?.pillar ?? "pos_grad",
      planned_minutes: durationMin,
      actual_minutes: logged,
      mode: "pomodoro",
    });
    setSavedNotice(`+${logged} min registrados`);
    window.setTimeout(() => setSavedNotice(null), 3500);
  };

  const handleSaveElapsed = async () => {
    const mins = Math.max(1, Math.round(elapsedSeconds / 60));
    setRunning(false);
    await handleComplete(mins);
    setSecondsLeft(durationMin * 60);
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-zinc-400">
          <Timer className="h-3.5 w-3.5 text-indigo-400" />
          Timer de Foco
        </div>
        <span className="text-[11px] text-zinc-500">Espaço = Play/Pause</span>
      </div>

      {/* Active linked block */}
      <div className="mt-3 rounded-lg border border-zinc-800/70 bg-zinc-900/50 p-3">
        {activeBlock ? (
          <div className="space-y-1.5">
            <PillarBadge pillar={activeBlock.pillar} compact />
            <p className="line-clamp-2 text-sm font-medium text-zinc-100">{activeBlock.title}</p>
          </div>
        ) : (
          <p className="text-xs text-zinc-500">
            Clique em um bloco à esquerda para vincular o foco (padrão: Plano Pós-Grad).
          </p>
        )}
      </div>

      {/* Countdown + Visual Time-Blindness Progress Bar */}
      <div className="mt-4 text-center">
        <div className="font-mono text-4xl font-semibold tracking-tight text-zinc-50">
          {mm}:{ss}
        </div>
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-zinc-800">
          <div
            className="h-full rounded-full bg-indigo-500 transition-all duration-500"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <div className="mt-1.5 flex justify-between text-[11px] text-zinc-500">
          <span>{Math.floor(elapsedSeconds / 60)}m decorridos</span>
          <span>Meta {durationMin}m</span>
        </div>
      </div>

      {/* Presets */}
      <div className="mt-4 grid grid-cols-4 gap-1.5">
        {PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => handleSelectPreset(p)}
            className={`rounded-md py-1.5 text-xs font-medium transition ${
              durationMin === p
                ? "bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-500/40"
                : "bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
            }`}
          >
            {p}m
          </button>
        ))}
      </div>

      {/* Controls */}
      <div className="mt-4 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setRunning((r) => !r)}
          className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-indigo-500 px-3 py-2 text-sm font-medium text-white transition hover:bg-indigo-400"
        >
          {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          {running ? "Pausar" : "Iniciar Foco"}
        </button>
        <button
          type="button"
          title="Reiniciar"
          onClick={() => {
            setRunning(false);
            setSecondsLeft(durationMin * 60);
          }}
          className="rounded-lg border border-zinc-800 bg-zinc-900 p-2 text-zinc-400 transition hover:text-zinc-200"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
        {elapsedSeconds >= 60 && (
          <button
            type="button"
            title="Registrar tempo decorrido agora"
            onClick={() => void handleSaveElapsed()}
            className="rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-2 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/25"
          >
            <Check className="h-4 w-4" />
          </button>
        )}
      </div>

      {savedNotice && (
        <div className="mt-3 rounded-md bg-emerald-500/10 px-3 py-1.5 text-center text-xs font-medium text-emerald-300">
          {savedNotice}
        </div>
      )}
    </div>
  );
};
