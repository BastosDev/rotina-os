import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  FileText,
  Globe,
  Layers,
  Moon,
  Plus,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { api } from "../api/client";
import type { DailyBlock, MdTask, PillarId, StudyMaterial, TodayResponse } from "../types";
import { PILLAR_CONFIG, PillarBadge } from "../components/PillarBadge";
import { PomodoroTimer } from "../components/PomodoroTimer";
import { TaskPickerModal } from "../components/TaskPickerModal";
import { CarryoverModal } from "../components/CarryoverModal";
import { CloseDayModal } from "../components/CloseDayModal";

interface TodayPageProps {
  todayDate: string;
  onChangeDate: (newDate: string) => void;
  onStartFocusOnly: (block: DailyBlock) => void;
  onOpenMaterial: (mat: StudyMaterial) => void;
  onToast: (msg: string) => void;
  refreshSignal: number;
}

function shiftDate(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export const TodayPage: React.FC<TodayPageProps> = ({
  todayDate,
  onChangeDate,
  onStartFocusOnly,
  onOpenMaterial,
  onToast,
  refreshSignal,
}) => {
  const [data, setData] = useState<TodayResponse | null>(null);
  const [allMaterials, setAllMaterials] = useState<StudyMaterial[]>([]);
  const [linkingBlockId, setLinkingBlockId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [lowEnergyMode, setLowEnergyMode] = useState(false);
  const [activeBlockId, setActiveBlockId] = useState<number | null>(null);
  const [expandedSteps, setExpandedSteps] = useState<Record<number, boolean>>({});
  const [newStepText, setNewStepText] = useState<Record<number, string>>({});
  const [pickerOpen, setPickerOpen] = useState(false);
  const [carryoverOpen, setCarryoverOpen] = useState(false);
  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [quickTitle, setQuickTitle] = useState("");
  const [quickPillar, setQuickPillar] = useState<PillarId>("pos_grad");
  const [quickMinutes, setQuickMinutes] = useState(30);
  const [quickEssential, setQuickEssential] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);

  const fetchToday = async () => {
    try {
      const [res, matsRes] = await Promise.all([
        api.getToday(todayDate),
        api.getMaterials(),
      ]);
      setData(res);
      setAllMaterials(matsRes.materials);
      if (!activeBlockId && res.blocks.length > 0) {
        const firstTodo = res.blocks.find((b) => b.status === "todo") ?? res.blocks[0];
        setActiveBlockId(firstTodo.id);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Erro ao carregar Hoje");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchToday();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayDate, refreshSignal]);

  const handleToggleBlock = async (block: DailyBlock) => {
    const nextStatus = block.status === "done" ? "todo" : "done";
    try {
      const res = await api.updateBlock(block.id, { status: nextStatus });
      if (res.md_synced) {
        onToast("Sincronizado automaticamente no arquivo .md!");
      }
      await fetchToday();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Erro ao atualizar bloco");
    }
  };

  const handleToggleEssential = async (block: DailyBlock) => {
    await api.updateBlock(block.id, { is_essential: !block.is_essential });
    await fetchToday();
  };

  const handleDeleteBlock = async (blockId: number) => {
    await api.deleteBlock(blockId);
    await fetchToday();
  };

  const handleToggleMicrostep = async (stepId: number, done: boolean) => {
    await api.updateMicrostep(stepId, { done });
    await fetchToday();
  };

  const handleAddMicrostep = async (blockId: number, title: string) => {
    if (!title.trim()) return;
    await api.addMicrostep(blockId, title.trim());
    setNewStepText((prev) => ({ ...prev, [blockId]: "" }));
    await fetchToday();
  };

  const handleSplit3x15 = async (block: DailyBlock) => {
    const defaults = [
      `Preparar ambiente e ler ponto de partida (${block.title.slice(0, 28)})`,
      "Executar núcleo prático sem distrações (15m)",
      "Registrar progresso / fechar revisão rápida (15m)",
    ];
    for (const s of defaults) {
      await api.addMicrostep(block.id, s);
    }
    setExpandedSteps((prev) => ({ ...prev, [block.id]: true }));
    await fetchToday();
  };

  const handleToggleHabit = async (habitId: number) => {
    await api.toggleHabit(habitId, todayDate);
    await fetchToday();
  };

  const handlePickMdTask = async (task: MdTask, minutes: number, isEssential: boolean) => {
    await api.createBlock({
      date: todayDate,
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
    setPickerOpen(false);
    onToast("Tarefa puxada do .md para Hoje");
    await fetchToday();
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    await api.createBlock({
      date: todayDate,
      title: quickTitle.trim(),
      pillar: quickPillar,
      block_group: quickPillar === "saude_treino" ? "Saúde & Treino" : "Foco Profundo",
      estimated_minutes: quickMinutes,
      is_essential: quickEssential,
      is_deep_study: quickPillar !== "saude_treino",
    });
    setQuickTitle("");
    setShowAddForm(false);
    await fetchToday();
  };

  if (loading || !data) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-zinc-500">
        Carregando rotina de hoje...
      </div>
    );
  }

  const visibleBlocks = lowEnergyMode
    ? data.blocks.filter((b) => b.is_essential).slice(0, 3)
    : data.blocks;

  const activeBlock =
    data.blocks.find((b) => b.id === activeBlockId) ??
    data.blocks.find((b) => b.status === "todo") ??
    null;

  const habitsDone = data.habits.filter((h) => h.done).length;

  const loadBarColor =
    data.load.load_state === "overloaded"
      ? "bg-rose-500"
      : data.load.load_state === "warning"
      ? "bg-amber-400"
      : "bg-indigo-500";

  const loadBadgeText =
    data.load.load_state === "overloaded"
      ? "Acima do teto — considere mover 1 bloco"
      : data.load.load_state === "warning"
      ? "Perto do limite diário (>85%)"
      : "Carga equilibrada";

  return (
    <div className="space-y-5">
      {/* Guilt-free Carryover Banner */}
      {data.carryover_items.length > 0 && (
        <div className="flex flex-col gap-3 rounded-xl border border-indigo-500/25 bg-indigo-500/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Sparkles className="h-4 w-4 shrink-0 text-indigo-300" />
            <p className="text-sm text-zinc-200">
              <span className="font-medium">{data.carryover_items.length} pendência(s)</span> de dias
              anteriores aguardando destino — sem culpa.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCarryoverOpen(true)}
            className="shrink-0 rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-400"
          >
            Reorganizar pendências
          </button>
        </div>
      )}

      {/* Header Strip */}
      <div className="flex flex-col gap-4 rounded-xl border border-zinc-800/80 bg-[#111114] p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChangeDate(shiftDate(todayDate, -1))}
              className="rounded-md border border-zinc-800 p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-base font-semibold text-zinc-100">
              <Calendar className="h-4 w-4 text-indigo-400" />
              <span>{todayDate}</span>
            </div>
            <button
              type="button"
              onClick={() => onChangeDate(shiftDate(todayDate, 1))}
              className="rounded-md border border-zinc-800 p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <span className="ml-2 font-mono text-xs text-zinc-400">
              {data.load.completed_blocks}/{data.load.total_blocks} blocos · {data.focused_minutes}m
              focados
            </span>
          </div>

          {/* Visual Daily Deep-Study Load Meter */}
          <div className="flex items-center gap-3 pt-1">
            <div className="h-2 w-48 overflow-hidden rounded-full bg-zinc-800">
              <div
                className={`h-full rounded-full transition-all duration-300 ${loadBarColor}`}
                style={{ width: `${Math.min(100, data.load.load_pct)}%` }}
              />
            </div>
            <span className="font-mono text-xs text-zinc-300">
              {data.load.planned_deep_minutes}/{data.load.limit_minutes}m ({data.load.load_pct}%)
            </span>
            <span
              className={`text-xs ${
                data.load.load_state === "overloaded"
                  ? "text-rose-400"
                  : data.load.load_state === "warning"
                  ? "text-amber-300"
                  : "text-zinc-500"
              }`}
            >
              {loadBadgeText}
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setLowEnergyMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              lowEnergyMode
                ? "border-amber-500/50 bg-amber-500/15 text-amber-200"
                : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            {lowEnergyMode ? "Modo Energia Baixa ATIVO" : "Dia de Energia Baixa"}
          </button>
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <Layers className="h-3.5 w-3.5 text-indigo-400" />
            Puxar do .md
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Bloco
          </button>
          <button
            type="button"
            title="Recarregar roteiro detalhado da semana para este dia"
            onClick={async () => {
              await api.seedWeek(todayDate, "day", true);
              onToast("Roteiro detalhado recarregado para hoje!");
              await fetchToday();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Roteiro
          </button>
          <button
            type="button"
            onClick={() => setCloseModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-400"
          >
            <Moon className="h-3.5 w-3.5" />
            Fechar Dia
          </button>
        </div>
      </div>

      {/* Compact Daily Habits Strip */}
      <div className="rounded-xl border border-zinc-800/80 bg-[#111114] px-5 py-3.5">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-wider text-zinc-400">
            Mínimo Diário (1 clique)
          </span>
          <span className="font-mono text-xs text-zinc-400">
            {habitsDone}/{data.habits.length} concluídos
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {data.habits.map((h) => (
            <button
              key={h.id}
              type="button"
              onClick={() => void handleToggleHabit(h.id)}
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                h.done
                  ? "animate-check-pop border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                  : "border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-700"
              }`}
            >
              <span
                className={`flex h-3.5 w-3.5 items-center justify-center rounded border text-[10px] ${
                  h.done ? "border-emerald-400 bg-emerald-500 text-zinc-950" : "border-zinc-600"
                }`}
              >
                {h.done && "✓"}
              </span>
              <span className={h.done ? "line-through opacity-80" : ""}>{h.title}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Optional Quick Add Form */}
      {showAddForm && (
        <form
          onSubmit={(e) => void handleQuickAdd(e)}
          className="flex flex-wrap items-center gap-2.5 rounded-xl border border-zinc-800 bg-[#111114] p-4"
        >
          <input
            autoFocus
            type="text"
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder="Novo bloco para hoje..."
            className="min-w-[220px] flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-100 focus:border-indigo-500 focus:outline-none"
          />
          <select
            value={quickPillar}
            onChange={(e) => setQuickPillar(e.target.value as PillarId)}
            className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200"
          >
            {(Object.keys(PILLAR_CONFIG) as PillarId[]).map((pid) => (
              <option key={pid} value={pid}>
                {PILLAR_CONFIG[pid].label}
              </option>
            ))}
          </select>
          <select
            value={quickMinutes}
            onChange={(e) => setQuickMinutes(Number(e.target.value))}
            className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200"
          >
            <option value={15}>15m</option>
            <option value={30}>30m</option>
            <option value={45}>45m</option>
            <option value={60}>1h</option>
            <option value={90}>1h30</option>
          </select>
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={quickEssential}
              onChange={(e) => setQuickEssential(e.target.checked)}
            />
            Essencial
          </label>
          <button
            type="submit"
            className="rounded-lg bg-indigo-500 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-400"
          >
            Adicionar
          </button>
        </form>
      )}

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Blocks */}
        <div className="space-y-3 lg:col-span-8">
          {visibleBlocks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 bg-[#111114] p-8 text-center">
              <p className="text-sm text-zinc-400">
                {lowEnergyMode
                  ? "Nenhum bloco marcado como ★ Essencial hoje. Marque 1 a 3 prioridades ou carregue a grade."
                  : "Dia vazio. Carregue o protocolo padrão da semana ou puxe itens dos seus .md."}
              </p>
              {!lowEnergyMode && (
                <button
                  type="button"
                  onClick={async () => {
                    await api.seedWeek(todayDate, "day");
                    await fetchToday();
                  }}
                  className="mt-4 rounded-lg bg-indigo-500 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-400"
                >
                  Carregar grade padrão de hoje
                </button>
              )}
            </div>
          ) : (
            visibleBlocks.map((block) => {
              const isDone = block.status === "done";
              const isSelected = activeBlock?.id === block.id;
              const stepsDone = block.microsteps.filter((s) => s.done).length;
              const showSteps = expandedSteps[block.id] || block.microsteps.length > 0;

              return (
                <div
                  key={block.id}
                  onClick={() => setActiveBlockId(block.id)}
                  className={`rounded-xl border p-4 transition ${
                    isSelected
                      ? "border-indigo-500/40 bg-[#141419]"
                      : "border-zinc-800/80 bg-[#111114] hover:border-zinc-700/80"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleToggleBlock(block);
                      }}
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-xs transition ${
                        isDone
                          ? "animate-check-pop border-emerald-500 bg-emerald-500 text-zinc-950"
                          : "border-zinc-600 hover:border-indigo-400"
                      }`}
                    >
                      {isDone && "✓"}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <PillarBadge pillar={block.pillar} compact />
                        <span className="inline-flex items-center gap-1 rounded-md bg-zinc-900 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                          <Clock className="h-3 w-3 text-zinc-500" />
                          {block.estimated_minutes}m
                        </span>
                        <span className="text-[11px] text-zinc-500">{block.block_group}</span>
                        {block.md_file_path && (
                          <span className="rounded bg-zinc-800/90 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                            .md sync
                          </span>
                        )}
                      </div>

                      <p
                        className={`mt-1.5 text-sm font-medium ${
                          isDone ? "text-zinc-500 line-through" : "text-zinc-100"
                        }`}
                      >
                        {block.title}
                      </p>

                      {block.execution_hint && (
                        <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                          {block.execution_hint}
                        </p>
                      )}

                      {/* Direct 1-click Study Materials Chips */}
                      <div
                        className="mt-2.5 flex flex-wrap items-center gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {(block.materials ?? []).map((mat) => (
                          <div
                            key={mat.id}
                            className="inline-flex items-center overflow-hidden rounded-lg border border-indigo-500/30 bg-indigo-500/10 text-[11px] text-indigo-200"
                          >
                            <button
                              type="button"
                              onClick={() => onOpenMaterial(mat)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 transition hover:bg-indigo-500/20"
                            >
                              {mat.kind === "pdf" ? (
                                <FileText className="h-3 w-3 text-emerald-400" />
                              ) : mat.kind === "placeholder" ? (
                                <BookOpen className="h-3 w-3 text-amber-400" />
                              ) : (
                                <Globe className="h-3 w-3 text-indigo-300" />
                              )}
                              <span>
                                {mat.title}
                                {mat.kind === "pdf" ? ` · p.${mat.last_page}` : ""}
                              </span>
                            </button>
                            <button
                              type="button"
                              title="Desvincular material"
                              onClick={async () => {
                                await api.detachBlockMaterial(block.id, mat.id);
                                await fetchToday();
                              }}
                              className="border-l border-indigo-500/20 px-1.5 py-1 text-indigo-300/60 hover:bg-indigo-500/20 hover:text-rose-300"
                            >
                              <X className="h-2.5 w-2.5" />
                            </button>
                          </div>
                        ))}

                        {linkingBlockId === block.id ? (
                          <select
                            autoFocus
                            defaultValue=""
                            onBlur={() => setLinkingBlockId(null)}
                            onChange={async (e) => {
                              const mid = Number(e.target.value);
                              setLinkingBlockId(null);
                              if (!mid) return;
                              await api.attachBlockMaterial(block.id, mid);
                              onToast("Material vinculado ao bloco!");
                              await fetchToday();
                            }}
                            className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-[11px] text-zinc-200"
                          >
                            <option value="">Escolher material...</option>
                            {allMaterials.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.title}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setLinkingBlockId(block.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-dashed border-zinc-800 px-2 py-1 text-[11px] text-zinc-500 transition hover:border-zinc-700 hover:text-zinc-300"
                          >
                            <Plus className="h-2.5 w-2.5" />
                            Material
                          </button>
                        )}
                      </div>

                      {/* Micro-steps area */}
                      {showSteps && (
                        <div
                          className="mt-3 space-y-1.5 border-l-2 border-zinc-800 pl-3"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {block.microsteps.length > 0 && (
                            <div className="mb-1 flex items-center gap-2 text-[11px] text-zinc-500">
                              <span>
                                Micro-passos ({stepsDone}/{block.microsteps.length})
                              </span>
                            </div>
                          )}
                          {block.microsteps.map((step) => (
                            <div key={step.id} className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleToggleMicrostep(step.id, !step.done)}
                                className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border text-[9px] ${
                                  step.done
                                    ? "animate-check-pop border-emerald-500 bg-emerald-500 text-zinc-950"
                                    : "border-zinc-600"
                                }`}
                              >
                                {step.done && "✓"}
                              </button>
                              <span
                                className={`text-xs ${
                                  step.done ? "text-zinc-500 line-through" : "text-zinc-300"
                                }`}
                              >
                                {step.title}
                              </span>
                            </div>
                          ))}

                          {expandedSteps[block.id] && (
                            <div className="flex items-center gap-2 pt-1">
                              <input
                                type="text"
                                value={newStepText[block.id] ?? ""}
                                onChange={(e) =>
                                  setNewStepText((p) => ({ ...p, [block.id]: e.target.value }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    void handleAddMicrostep(block.id, newStepText[block.id] ?? "");
                                  }
                                }}
                                placeholder="Novo micro-passo..."
                                className="flex-1 rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-200 focus:border-indigo-500 focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  void handleAddMicrostep(block.id, newStepText[block.id] ?? "")
                                }
                                className="rounded bg-zinc-800 px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-700"
                              >
                                + Passo
                              </button>
                              {block.microsteps.length === 0 && (
                                <button
                                  type="button"
                                  onClick={() => void handleSplit3x15(block)}
                                  className="rounded bg-indigo-500/15 px-2 py-1 text-[11px] text-indigo-300 hover:bg-indigo-500/25"
                                >
                                  Quebrar 3x 15m
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Card Controls */}
                    <div
                      className="flex shrink-0 items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        title="Modo Só Agora (Foco Único)"
                        onClick={() => onStartFocusOnly(block)}
                        className="rounded-lg border border-indigo-500/30 bg-indigo-500/15 px-2.5 py-1 text-[11px] font-medium text-indigo-300 transition hover:bg-indigo-500/25"
                      >
                        Só Agora
                      </button>
                      <button
                        type="button"
                        title="Marcar como Essencial (Energia Baixa)"
                        onClick={() => void handleToggleEssential(block)}
                        className={`rounded-md p-1.5 transition ${
                          block.is_essential
                            ? "text-amber-400"
                            : "text-zinc-600 hover:text-zinc-300"
                        }`}
                      >
                        <Star className="h-3.5 w-3.5" fill={block.is_essential ? "currentColor" : "none"} />
                      </button>
                      <button
                        type="button"
                        title="Micro-passos"
                        onClick={() =>
                          setExpandedSteps((prev) => ({ ...prev, [block.id]: !prev[block.id] }))
                        }
                        className="rounded-md p-1.5 text-zinc-500 hover:text-zinc-200"
                      >
                        {expandedSteps[block.id] ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        title="Remover bloco"
                        onClick={() => void handleDeleteBlock(block.id)}
                        className="rounded-md p-1.5 text-zinc-600 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right Rail: Pomodoro + Critical Deadlines */}
        <div className="space-y-4 lg:col-span-4">
          <PomodoroTimer
            activeBlock={activeBlock}
            todayDate={todayDate}
            onLogSession={async (payload) => {
              await api.logFocusSession(payload);
              await fetchToday();
            }}
          />

          <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-zinc-400">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
              Próximos Prazos Críticos
            </div>
            <div className="mt-3 space-y-2.5">
              {data.deadlines.map((m) => (
                <div
                  key={m.id}
                  className="rounded-lg border border-zinc-800/70 bg-zinc-900/40 px-3 py-2.5"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-mono text-amber-300">{m.due_date ?? m.quarter}</span>
                    <span className="text-zinc-500">{m.quarter}</span>
                  </div>
                  <p className="mt-1 text-xs font-medium text-zinc-200">{m.title}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {pickerOpen && (
        <TaskPickerModal
          targetDate={todayDate}
          onClose={() => setPickerOpen(false)}
          onPickTask={handlePickMdTask}
        />
      )}

      {carryoverOpen && (
        <CarryoverModal
          items={data.carryover_items}
          onClose={() => setCarryoverOpen(false)}
          onResolve={async (actions) => {
            await api.resolveCarryover(todayDate, actions);
            onToast("Pendências reorganizadas sem culpa!");
            await fetchToday();
          }}
        />
      )}

      {closeModalOpen && (
        <CloseDayModal
          dateStr={todayDate}
          blocks={data.blocks}
          focusedMinutes={data.focused_minutes}
          onClose={() => setCloseModalOpen(false)}
          onSubmit={async (payload) => {
            await api.closeDay(payload);
            onToast("Dia fechado com sucesso!");
            await fetchToday();
          }}
        />
      )}
    </div>
  );
};
