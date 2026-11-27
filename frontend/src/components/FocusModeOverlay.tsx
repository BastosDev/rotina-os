import React, { useEffect, useState } from "react";
import { BookOpen, CheckCircle2, FileText, Globe, Pause, Play, Plus, Sparkles, X } from "lucide-react";
import type { DailyBlock, StudyMaterial } from "../types";
import { PillarBadge } from "./PillarBadge";

interface FocusModeOverlayProps {
  block: DailyBlock;
  todayDate: string;
  onClose: () => void;
  onOpenMaterial: (mat: StudyMaterial) => void;
  onToggleBlockDone: (block: DailyBlock) => Promise<void>;
  onToggleMicrostep: (stepId: number, done: boolean) => Promise<void>;
  onAddMicrostep: (blockId: number, title: string) => Promise<void>;
  onLogSession: (payload: {
    block_id: number;
    date: string;
    pillar: string;
    planned_minutes: number;
    actual_minutes: number;
    mode: string;
  }) => Promise<void>;
  onCaptureInbox: (text: string) => Promise<void>;
}

export const FocusModeOverlay: React.FC<FocusModeOverlayProps> = ({
  block,
  todayDate,
  onClose,
  onOpenMaterial,
  onToggleBlockDone,
  onToggleMicrostep,
  onAddMicrostep,
  onLogSession,
  onCaptureInbox,
}) => {
  const initialMin = Math.min(50, Math.max(15, block.estimated_minutes || 25));
  const [durationMin, setDurationMin] = useState<number>(initialMin);
  const [secondsLeft, setSecondsLeft] = useState<number>(initialMin * 60);
  const [running, setRunning] = useState<boolean>(true);
  const [newStep, setNewStep] = useState("");
  const [dumpText, setDumpText] = useState("");
  const [dumpSaved, setDumpSaved] = useState(false);

  const totalSeconds = durationMin * 60;
  const elapsedSeconds = Math.max(0, totalSeconds - secondsLeft);
  const progressPct = totalSeconds > 0 ? Math.min(100, (elapsedSeconds / totalSeconds) * 100) : 0;

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const flushElapsedSession = async () => {
    const mins = Math.floor(elapsedSeconds / 60);
    if (mins >= 1) {
      await onLogSession({
        block_id: block.id,
        date: todayDate,
        pillar: block.pillar,
        planned_minutes: durationMin,
        actual_minutes: mins,
        mode: "focus_only",
      });
    }
  };

  const handleExit = async () => {
    setRunning(false);
    await flushElapsedSession();
    onClose();
  };

  const handleFinishTask = async () => {
    setRunning(false);
    await flushElapsedSession();
    if (block.status !== "done") {
      await onToggleBlockDone(block);
    }
    onClose();
  };

  const handleAddStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStep.trim()) return;
    await onAddMicrostep(block.id, newStep.trim());
    setNewStep("");
  };

  const handleDump = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dumpText.trim()) return;
    await onCaptureInbox(dumpText.trim());
    setDumpText("");
    setDumpSaved(true);
    window.setTimeout(() => setDumpSaved(false), 2200);
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#09090b]/98 px-6 py-8 backdrop-blur-md">
      <div className="w-full max-w-2xl">
        {/* Top bar */}
        <div className="mb-8 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-widest text-indigo-400">
            <Sparkles className="h-3.5 w-3.5" />
            Modo Só Agora — Foco Único
          </div>
          <button
            type="button"
            onClick={() => void handleExit()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 transition hover:bg-zinc-800"
          >
            <X className="h-3.5 w-3.5" />
            Sair do Foco
          </button>
        </div>

        {/* Main Card */}
        <div className="rounded-2xl border border-zinc-800 bg-[#111114] p-8 shadow-2xl">
          <div className="flex flex-wrap items-center gap-2.5">
            <PillarBadge pillar={block.pillar} />
            <span className="rounded-full bg-zinc-800/80 px-2.5 py-0.5 font-mono text-xs text-zinc-300">
              Estimado: {block.estimated_minutes}m
            </span>
          </div>

          <h1 className="mt-4 text-2xl font-semibold leading-snug text-zinc-50">{block.title}</h1>
          {block.execution_hint && (
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">{block.execution_hint}</p>
          )}

          {block.materials && block.materials.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {block.materials.map((mat) => (
                <button
                  key={mat.id}
                  type="button"
                  onClick={() => onOpenMaterial(mat)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/35 bg-indigo-500/15 px-3 py-1.5 text-xs font-medium text-indigo-200 transition hover:bg-indigo-500/25"
                >
                  {mat.kind === "pdf" ? (
                    <FileText className="h-3.5 w-3.5 text-emerald-400" />
                  ) : mat.kind === "placeholder" ? (
                    <BookOpen className="h-3.5 w-3.5 text-amber-400" />
                  ) : (
                    <Globe className="h-3.5 w-3.5 text-indigo-300" />
                  )}
                  Abrir {mat.title}
                </button>
              ))}
            </div>
          )}

          {/* Large anti-time-blindness timer */}
          <div className="mt-8 rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-6">
            <div className="flex items-end justify-between">
              <div className="font-mono text-5xl font-semibold tracking-tight text-zinc-50">
                {mm}:{ss}
              </div>
              <div className="flex gap-1.5">
                {[15, 25, 45].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setDurationMin(m);
                      setSecondsLeft(m * 60);
                    }}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                      durationMin === m
                        ? "bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-500/40"
                        : "bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {m}m
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full rounded-full bg-indigo-500 transition-all duration-700"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setRunning((r) => !r)}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-400"
              >
                {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {running ? "Pausar" : "Retomar"}
              </button>
              <button
                type="button"
                onClick={() => void handleFinishTask()}
                className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-sm font-medium text-emerald-300 transition hover:bg-emerald-500/25"
              >
                <CheckCircle2 className="h-4 w-4" />
                Concluir Tarefa
              </button>
            </div>
          </div>

          {/* Micro-steps */}
          <div className="mt-6">
            <h2 className="text-xs font-medium uppercase tracking-wider text-zinc-400">
              Micro-passos (próxima ação minúscula)
            </h2>
            <div className="mt-2.5 space-y-2">
              {block.microsteps.map((step) => (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => void onToggleMicrostep(step.id, !step.done)}
                  className="flex w-full items-center gap-3 rounded-lg border border-zinc-800/80 bg-zinc-900/50 px-3.5 py-2 text-left text-sm transition hover:border-zinc-700"
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      step.done
                        ? "animate-check-pop border-emerald-500 bg-emerald-500 text-zinc-950"
                        : "border-zinc-600"
                    }`}
                  >
                    {step.done && "✓"}
                  </span>
                  <span className={step.done ? "text-zinc-500 line-through" : "text-zinc-200"}>
                    {step.title}
                  </span>
                </button>
              ))}
            </div>
            <form onSubmit={(e) => void handleAddStep(e)} className="mt-2.5 flex gap-2">
              <input
                type="text"
                value={newStep}
                onChange={(e) => setNewStep(e.target.value)}
                placeholder="Quebrar em um passo menor (ex.: Abrir VS Code e ler enunciado)..."
                className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Passo
              </button>
            </form>
          </div>
        </div>

        {/* Discreet Brain Dump inside Focus Mode */}
        <form onSubmit={(e) => void handleDump(e)} className="mt-4 flex items-center gap-2">
          <input
            type="text"
            value={dumpText}
            onChange={(e) => setDumpText(e.target.value)}
            placeholder="Surgiu uma distração? Despeje aqui para inbox.md sem sair do foco..."
            className="flex-1 rounded-xl border border-zinc-800/80 bg-[#111114] px-4 py-2.5 text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-indigo-500/60 focus:outline-none"
          />
          {dumpSaved && (
            <span className="text-xs font-medium text-emerald-400">Salvo em inbox.md!</span>
          )}
        </form>
      </div>
    </div>
  );
};
