import React, { useEffect, useState } from "react";
import { Award, Compass, GraduationCap, Milestone, Save } from "lucide-react";
import { api } from "../api/client";
import type { GradMilestone, GradProfile, GradScholarship, PillarDashboard } from "../types";

interface GradPlanPageProps {
  onToast: (msg: string) => void;
  refreshSignal: number;
}

export const GradPlanPage: React.FC<GradPlanPageProps> = ({ onToast, refreshSignal }) => {
  const [pillars, setPillars] = useState<PillarDashboard[]>([]);
  const [profile, setProfile] = useState<GradProfile | null>(null);
  const [milestones, setMilestones] = useState<GradMilestone[]>([]);
  const [scholarships, setScholarships] = useState<GradScholarship[]>([]);
  const [tracks, setTracks] = useState<
    { id: string; name: string; summary: string; scholarships: string }[]
  >([]);
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    const res = await api.getGradPlan();
    setPillars(res.pillars);
    setProfile(res.profile);
    setMilestones(res.milestones);
    setScholarships(res.scholarships);
    setTracks(res.tracks);
  };

  useEffect(() => {
    void loadData();
  }, [refreshSignal]);

  const handleSaveProfile = async () => {
    if (!profile) return;
    setSaving(true);
    try {
      const updated = await api.updateGradProfile(profile);
      setProfile(updated);
      onToast("KPIs da Pós-Graduação atualizados!");
    } finally {
      setSaving(false);
    }
  };

  const handleCycleMilestone = async (m: GradMilestone) => {
    const next =
      m.status === "pending" ? "in_progress" : m.status === "in_progress" ? "done" : "pending";
    const updated = await api.updateMilestone(m.id, { status: next });
    setMilestones((prev) => prev.map((x) => (x.id === m.id ? updated : x)));
  };

  const handleScholarshipStatus = async (
    s: GradScholarship,
    status: GradScholarship["status"]
  ) => {
    const updated = await api.updateScholarship(s.id, { status });
    setScholarships((prev) => prev.map((x) => (x.id === s.id ? updated : x)));
  };

  if (!profile) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-zinc-500">
        Carregando Plano de Pós-Graduação...
      </div>
    );
  }

  const horizonLabels: { key: GradMilestone["horizon"]; label: string; sub: string }[] = [
    { key: "curto", label: "Curto Prazo", sub: "Nov/2026 – Fev/2027" },
    { key: "medio", label: "Médio Prazo", sub: "Mar/2027 – Dez/2027" },
    { key: "longo", label: "Longo Prazo", sub: "2028+ Aplicações" },
  ];

  return (
    <div className="space-y-6">
      {/* 5 Strategic Pillar Progress Bars */}
      <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Compass className="h-4 w-4 text-indigo-400" />
            <h2 className="text-base font-semibold text-zinc-100">
              Progresso Estratégico — Os 5 Pilares
            </h2>
          </div>
          <span className="text-xs text-zinc-500">Checkboxes .md + Foco dos últimos 7 dias</span>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-5">
          {pillars.map((p) => (
            <div
              key={p.id}
              className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-3.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-200">{p.short}</span>
                <span className="font-mono text-xs text-zinc-400">{p.md_pct}%</span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${p.md_pct}%`, backgroundColor: p.color }}
                />
              </div>
              <div className="mt-2.5 flex justify-between text-[11px] text-zinc-500">
                <span>
                  {p.md_completed}/{p.md_total} .md
                </span>
                <span>{p.focused_minutes_7d}m (7d)</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* KPIs da Pós-Graduação (Editable) */}
      <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GraduationCap className="h-4 w-4 text-indigo-400" />
            <h2 className="text-base font-semibold text-zinc-100">
              Painel do Candidato (IFBA → Mestrado Exterior 2028+)
            </h2>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveProfile()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-400"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? "Salvando..." : "Salvar Indicadores"}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className="rounded-xl border border-zinc-800/70 bg-zinc-900/40 p-3">
            <label className="text-[11px] text-zinc-500">CR IFBA (Meta ≥ {profile.target_cr})</label>
            <input
              type="number"
              step="0.01"
              value={profile.current_cr}
              onChange={(e) => setProfile({ ...profile, current_cr: Number(e.target.value) })}
              className="mt-1 w-full rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1 font-mono text-base font-semibold text-zinc-100"
            />
          </div>

          <div className="rounded-xl border border-zinc-800/70 bg-zinc-900/40 p-3">
            <label className="text-[11px] text-zinc-500">
              Fundo Liberdade (Meta R$ {profile.target_reserve_brl})
            </label>
            <input
              type="number"
              step="100"
              value={profile.reserve_brl}
              onChange={(e) => setProfile({ ...profile, reserve_brl: Number(e.target.value) })}
              className="mt-1 w-full rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1 font-mono text-base font-semibold text-emerald-300"
            />
          </div>

          <div className="rounded-xl border border-zinc-800/70 bg-zinc-900/40 p-3">
            <label className="text-[11px] text-zinc-500">
              Simulado DET (Meta {profile.target_det_score}+)
            </label>
            <input
              type="number"
              value={profile.current_det_score ?? ""}
              placeholder="Ex.: 115"
              onChange={(e) =>
                setProfile({
                  ...profile,
                  current_det_score: e.target.value ? Number(e.target.value) : null,
                })
              }
              className="mt-1 w-full rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1 font-mono text-base font-semibold text-zinc-100"
            />
          </div>

          <div className="rounded-xl border border-zinc-800/70 bg-zinc-900/40 p-3">
            <label className="text-[11px] text-zinc-500">
              TOEFL Band (Meta {profile.target_toefl_band})
            </label>
            <input
              type="number"
              step="0.5"
              value={profile.current_toefl_band ?? ""}
              placeholder="Ex.: 4.5"
              onChange={(e) =>
                setProfile({
                  ...profile,
                  current_toefl_band: e.target.value ? Number(e.target.value) : null,
                })
              }
              className="mt-1 w-full rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1 font-mono text-base font-semibold text-zinc-100"
            />
          </div>

          <div className="rounded-xl border border-zinc-800/70 bg-zinc-900/40 p-3">
            <label className="text-[11px] text-zinc-500">Trilha (Checkpoint Jun/27)</label>
            <select
              value={profile.selected_track}
              onChange={(e) => setProfile({ ...profile, selected_track: e.target.value })}
              className="mt-1 w-full rounded border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-200"
            >
              <option value="em_definicao">Em definição (até Jun/27)</option>
              <option value="trilha_a">Trilha A — Física Computacional</option>
              <option value="trilha_b">Trilha B — Dados / SciML</option>
              <option value="trilha_c">Trilha C — HPC / Algoritmos</option>
            </select>
          </div>

          <div className="rounded-xl border border-zinc-800/70 bg-zinc-900/40 p-3">
            <label className="text-[11px] text-zinc-500">Iniciação Científica (IC)</label>
            <select
              value={profile.ic_status}
              onChange={(e) => setProfile({ ...profile, ic_status: e.target.value })}
              className="mt-1 w-full rounded border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-200"
            >
              <option value="prospeccao">Prospecção</option>
              <option value="submetida">Proposta submetida</option>
              <option value="ativa">IC / PIVIC Ativa</option>
              <option value="publicada">Artigo / Resumo publicado</option>
            </select>
          </div>

          <div className="rounded-xl border border-zinc-800/70 bg-zinc-900/40 p-3">
            <label className="text-[11px] text-zinc-500">Clube de Programação Competitiva</label>
            <select
              value={profile.cp_club_status}
              onChange={(e) => setProfile({ ...profile, cp_club_status: e.target.value })}
              className="mt-1 w-full rounded border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-200"
            >
              <option value="planejamento">Rascunho / Planejamento</option>
              <option value="oficializado">Oficializado (Tutor IFBA)</option>
              <option value="ativo">Encontros semanais ativos</option>
            </select>
          </div>

          <div className="rounded-xl border border-zinc-800/70 bg-zinc-900/40 p-3">
            <label className="text-[11px] text-zinc-500">Projetos Sci / Palestras / Cartas</label>
            <div className="mt-1 grid grid-cols-3 gap-1">
              <input
                type="number"
                title="Projetos Científicos GitHub"
                value={profile.scientific_projects_count}
                onChange={(e) =>
                  setProfile({ ...profile, scientific_projects_count: Number(e.target.value) })
                }
                className="rounded border border-zinc-800 bg-zinc-950 px-1.5 py-1 text-center font-mono text-xs text-zinc-100"
              />
              <input
                type="number"
                title="Palestras / Minicursos"
                value={profile.lectures_count}
                onChange={(e) =>
                  setProfile({ ...profile, lectures_count: Number(e.target.value) })
                }
                className="rounded border border-zinc-800 bg-zinc-950 px-1.5 py-1 text-center font-mono text-xs text-zinc-100"
              />
              <input
                type="number"
                title="Cartas de Recomendação"
                value={profile.recommendation_letters_count}
                onChange={(e) =>
                  setProfile({ ...profile, recommendation_letters_count: Number(e.target.value) })
                }
                className="rounded border border-zinc-800 bg-zinc-950 px-1.5 py-1 text-center font-mono text-xs text-zinc-100"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Quarterly Timeline */}
      <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Milestone className="h-4 w-4 text-indigo-400" />
            <h2 className="text-base font-semibold text-zinc-100">
              Linha do Tempo Trimestral (2026 → 2028+)
            </h2>
          </div>
          <span className="text-xs text-zinc-500">Clique no status para alternar</span>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {horizonLabels.map((h) => (
            <div key={h.key} className="space-y-2.5 rounded-xl border border-zinc-800/70 bg-zinc-950/40 p-4">
              <div className="border-b border-zinc-800 pb-2">
                <h3 className="text-sm font-semibold text-zinc-100">{h.label}</h3>
                <p className="text-[11px] text-zinc-500">{h.sub}</p>
              </div>
              {milestones
                .filter((m) => m.horizon === h.key)
                .map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => void handleCycleMilestone(m)}
                    className="w-full rounded-lg border border-zinc-800/80 bg-[#111114] p-3 text-left transition hover:border-zinc-700"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-zinc-400">
                        {m.quarter} {m.due_date ? `· ${m.due_date}` : ""}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          m.status === "done"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : m.status === "in_progress"
                            ? "bg-indigo-500/20 text-indigo-300"
                            : "bg-zinc-800 text-zinc-400"
                        }`}
                      >
                        {m.status === "done"
                          ? "Concluído"
                          : m.status === "in_progress"
                          ? "Em andamento"
                          : "Pendente"}
                      </span>
                    </div>
                    <p
                      className={`mt-1.5 text-xs font-medium ${
                        m.status === "done" ? "text-zinc-500 line-through" : "text-zinc-200"
                      }`}
                    >
                      {m.title}
                    </p>
                    {m.notes && <p className="mt-1 text-[11px] text-zinc-500">{m.notes}</p>}
                  </button>
                ))}
            </div>
          ))}
        </div>
      </div>

      {/* Target Scholarships & Tracks */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5 lg:col-span-8">
          <div className="mb-4 flex items-center gap-2">
            <Award className="h-4 w-4 text-indigo-400" />
            <h2 className="text-base font-semibold text-zinc-100">Radar das 6 Bolsas-Alvo</h2>
          </div>
          <div className="space-y-2.5">
            {scholarships.map((s) => (
              <div
                key={s.id}
                className="flex flex-col gap-2 rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-indigo-400">#{s.priority}</span>
                    <span className="text-sm font-semibold text-zinc-100">{s.name}</span>
                    <span className="text-xs text-zinc-500">({s.country})</span>
                  </div>
                  <p className="text-xs text-zinc-300">{s.funding_summary}</p>
                  <p className="text-[11px] text-zinc-500">
                    Requisito crítico: {s.critical_requirement}
                  </p>
                </div>
                <select
                  value={s.status}
                  onChange={(e) =>
                    void handleScholarshipStatus(s, e.target.value as GradScholarship["status"])
                  }
                  className="shrink-0 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200"
                >
                  <option value="observando">Observando</option>
                  <option value="elegivel">Elegível</option>
                  <option value="preparando">Preparando dossiê</option>
                  <option value="aplicada">Aplicada</option>
                  <option value="aprovada">Aprovada</option>
                </select>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-zinc-800/80 bg-[#111114] p-5 lg:col-span-4">
          <h2 className="text-base font-semibold text-zinc-100">Trilhas A / B / C</h2>
          <p className="text-xs text-zinc-500">Decisão definitiva no Checkpoint de Junho/2027.</p>
          {tracks.map((tr) => {
            const active = profile.selected_track === tr.id;
            return (
              <div
                key={tr.id}
                className={`rounded-xl border p-3.5 ${
                  active
                    ? "border-indigo-500/50 bg-indigo-500/10"
                    : "border-zinc-800/80 bg-zinc-900/40"
                }`}
              >
                <h3 className="text-xs font-semibold text-zinc-100">{tr.name}</h3>
                <p className="mt-1 text-xs text-zinc-400">{tr.summary}</p>
                <p className="mt-2 text-[11px] text-indigo-300">{tr.scholarships}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
