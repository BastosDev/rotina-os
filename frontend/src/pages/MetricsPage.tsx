import React, { useEffect, useState } from "react";
import { AlertCircle, BarChart3, CheckCircle2, Save } from "lucide-react";
import { api } from "../api/client";
import type { WeeklyAnalyticsResponse } from "../types";

interface MetricsPageProps {
  todayDate: string;
  onToast: (msg: string) => void;
  refreshSignal: number;
}

export const MetricsPage: React.FC<MetricsPageProps> = ({
  todayDate,
  onToast,
  refreshSignal,
}) => {
  const [data, setData] = useState<WeeklyAnalyticsResponse | null>(null);
  const [priorities, setPriorities] = useState<string[]>(["", "", ""]);
  const [notes, setNotes] = useState("");
  const [savingReview, setSavingReview] = useState(false);

  const loadAnalytics = async () => {
    const res = await api.getWeeklyAnalytics(todayDate);
    setData(res);
    const p = [...(res.weekly_review.priorities || [])];
    while (p.length < 3) p.push("");
    setPriorities(p.slice(0, 3));
    setNotes(res.weekly_review.notes || "");
  };

  useEffect(() => {
    void loadAnalytics();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayDate, refreshSignal]);

  const handleSaveWeeklyReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setSavingReview(true);
    try {
      await api.saveWeeklyReview({
        week_start: data.weekly_review.week_start,
        priorities,
        notes,
      });
      onToast("Prioridades da semana salvas!");
    } finally {
      setSavingReview(false);
    }
  };

  if (!data) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-zinc-500">
        Carregando métricas semanais...
      </div>
    );
  }

  const maxDayMin = Math.max(
    60,
    ...data.daily_series.map((d) => Math.max(d.planned_minutes, d.realized_minutes))
  );
  const maxPillarMin = Math.max(
    30,
    ...data.pillar_breakdown.map((p) => Math.max(p.planned_minutes, p.focused_minutes))
  );

  return (
    <div className="space-y-5">
      {/* Strategic Neglect Alerts */}
      {data.alerts.length > 0 && (
        <div className="space-y-2 rounded-xl border border-amber-500/25 bg-amber-500/10 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
            <AlertCircle className="h-4 w-4" />
            Alertas de Equilíbrio (Últimos 7 dias)
          </div>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {data.alerts.map((a) => (
              <div
                key={a.pillar}
                className="rounded-lg border border-amber-500/20 bg-zinc-950/60 px-3 py-2 text-xs text-zinc-200"
              >
                {a.message}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-4">
          <div className="text-xs text-zinc-500">Planejado (7 dias)</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-zinc-100">
            {(data.summary.total_planned_minutes / 60).toFixed(1)}h
          </div>
        </div>
        <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-4">
          <div className="text-xs text-zinc-500">Foco Real (Pomodoro)</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-indigo-300">
            {(data.summary.total_focused_minutes / 60).toFixed(1)}h
          </div>
        </div>
        <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-4">
          <div className="text-xs text-zinc-500">Taxa de Conclusão</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-emerald-300">
            {data.summary.completion_rate}%
          </div>
        </div>
        <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-4">
          <div className="text-xs text-zinc-500">Blocos Concluídos</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-zinc-100">
            {data.summary.completed_blocks}/{data.summary.total_blocks}
          </div>
        </div>
      </div>

      {/* Planned vs Realized SVG Bar Chart + Hours by Pillar */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-indigo-400" />
              <h2 className="text-sm font-semibold text-zinc-100">
                Planejado vs. Realizado (Últimos 7 dias)
              </h2>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-zinc-400">
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-zinc-700" /> Planejado
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-indigo-500" /> Realizado
              </span>
            </div>
          </div>

          <div className="grid grid-cols-7 items-end gap-2 pt-4">
            {data.daily_series.map((d) => {
              const pHeight = Math.max(4, Math.round((d.planned_minutes / maxDayMin) * 140));
              const rHeight = Math.max(4, Math.round((d.realized_minutes / maxDayMin) * 140));
              return (
                <div key={d.date} className="flex flex-col items-center gap-2">
                  <div className="flex h-[150px] items-end gap-1.5">
                    <div
                      title={`Planejado: ${d.planned_minutes}m`}
                      className="w-3.5 rounded-t bg-zinc-700 transition-all"
                      style={{ height: `${pHeight}px` }}
                    />
                    <div
                      title={`Foco Real: ${d.realized_minutes}m`}
                      className="w-3.5 rounded-t bg-indigo-500 transition-all"
                      style={{ height: `${rHeight}px` }}
                    />
                  </div>
                  <div className="text-center">
                    <div className="text-[11px] font-medium text-zinc-300">
                      {d.label.split(" ")[0]}
                    </div>
                    <div className="font-mono text-[10px] text-zinc-500">
                      {d.realized_minutes}m
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Hours per Pillar */}
        <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5 lg:col-span-5">
          <h2 className="mb-4 text-sm font-semibold text-zinc-100">Horas por Pilar (7 dias)</h2>
          <div className="space-y-3.5">
            {data.pillar_breakdown.map((p) => {
              const wFocus = Math.min(100, Math.round((p.focused_minutes / maxPillarMin) * 100));
              return (
                <div key={p.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-200">{p.label}</span>
                    <span className="font-mono text-zinc-400">
                      {p.focused_minutes}m foco · {p.completed_blocks}/{p.total_blocks} blocos
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${wFocus}%`, backgroundColor: p.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Weekly Top 3 Priorities + Recent Daily Closure Logs */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <form
          onSubmit={(e) => void handleSaveWeeklyReview(e)}
          className="space-y-3 rounded-xl border border-zinc-800/80 bg-[#111114] p-5 lg:col-span-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-100">
              Top 3 Prioridades da Semana ({data.weekly_review.week_start})
            </h2>
            <button
              type="submit"
              disabled={savingReview}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-500 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-400"
            >
              <Save className="h-3 w-3" />
              Salvar
            </button>
          </div>
          {priorities.map((val, idx) => (
            <input
              key={idx}
              type="text"
              value={val}
              onChange={(e) => {
                const next = [...priorities];
                next[idx] = e.target.value;
                setPriorities(next);
              }}
              placeholder={`Prioridade #${idx + 1} da semana...`}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
            />
          ))}
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notas rápidas da revisão semanal..."
            className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
          />
        </form>

        <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5 lg:col-span-7">
          <h2 className="mb-3 text-sm font-semibold text-zinc-100">
            Histórico de Fechamentos Diários
          </h2>
          {data.recent_daily_reviews.length === 0 ? (
            <p className="py-6 text-center text-xs text-zinc-500">
              Use o botão “Fechar Dia” na aba Hoje para registrar seu primeiro log de 2 linhas.
            </p>
          ) : (
            <div className="space-y-2.5">
              {data.recent_daily_reviews.map((r) => (
                <div
                  key={r.date}
                  className="rounded-lg border border-zinc-800/70 bg-zinc-900/40 p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-zinc-200">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      {r.date}
                    </span>
                    <span className="font-mono text-zinc-400">
                      {r.completion_rate}% ({r.completed_blocks}/{r.total_blocks}) · {r.focused_minutes}m foco · Energia {r.energy_rating}/5
                    </span>
                  </div>
                  {r.worked_well && (
                    <p className="mt-1.5 text-emerald-300/90">+ Funcionou: {r.worked_well}</p>
                  )}
                  {r.blocked_by && (
                    <p className="mt-0.5 text-amber-300/90">- Travou: {r.blocked_by}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
