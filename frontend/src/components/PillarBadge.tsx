import React from "react";
import type { PillarId } from "../types";

export const PILLAR_CONFIG: Record<
  PillarId,
  { label: string; short: string; color: string; pillClass: string; dotClass: string }
> = {
  estagio_dados: {
    label: "Estágio & Dados",
    short: "Dados",
    color: "#10b981",
    pillClass: "border-emerald-500/25 bg-emerald-500/10 text-emerald-300",
    dotClass: "bg-emerald-400",
  },
  faculdade_ifba: {
    label: "Faculdade (IFBA)",
    short: "IFBA",
    color: "#f59e0b",
    pillClass: "border-amber-500/25 bg-amber-500/10 text-amber-300",
    dotClass: "bg-amber-400",
  },
  pos_grad: {
    label: "Plano Pós-Grad",
    short: "Pós-Grad",
    color: "#6366f1",
    pillClass: "border-indigo-500/25 bg-indigo-500/10 text-indigo-300",
    dotClass: "bg-indigo-400",
  },
  idiomas: {
    label: "Idiomas (EN/JP)",
    short: "Idiomas",
    color: "#a855f7",
    pillClass: "border-purple-500/25 bg-purple-500/10 text-purple-300",
    dotClass: "bg-purple-400",
  },
  saude_treino: {
    label: "Saúde & Treino",
    short: "Saúde",
    color: "#f43f5e",
    pillClass: "border-rose-500/25 bg-rose-500/10 text-rose-300",
    dotClass: "bg-rose-400",
  },
};

export const PillarBadge: React.FC<{ pillar: PillarId; compact?: boolean }> = ({
  pillar,
  compact = false,
}) => {
  const cfg = PILLAR_CONFIG[pillar] ?? PILLAR_CONFIG.pos_grad;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${cfg.pillClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dotClass}`} />
      {compact ? cfg.short : cfg.label}
    </span>
  );
};
