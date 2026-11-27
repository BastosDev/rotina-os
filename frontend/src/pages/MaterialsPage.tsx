import React, { useEffect, useState } from "react";
import {
  BookOpen,
  ExternalLink,
  FileText,
  Globe,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { api } from "../api/client";
import type { MaterialCategory, PillarId, StudyMaterial } from "../types";
import { PillarBadge } from "../components/PillarBadge";

interface MaterialsPageProps {
  onOpenMaterial: (mat: StudyMaterial) => void;
  onToast: (msg: string) => void;
  refreshSignal: number;
}

export const MaterialsPage: React.FC<MaterialsPageProps> = ({
  onOpenMaterial,
  onToast,
  refreshSignal,
}) => {
  const [categories, setCategories] = useState<MaterialCategory[]>([]);
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [selectedCat, setSelectedCat] = useState<string>("");
  const [kindFilter, setKindFilter] = useState<string>("");
  const [search, setSearch] = useState("");
  const [showAddLink, setShowAddLink] = useState(false);
  const [showUploadPdf, setShowUploadPdf] = useState(false);

  // New link form
  const [newTitle, setNewTitle] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const [newCategory, setNewCategory] = useState("ingles");
  const [newSubtheme, setNewSubtheme] = useState("");
  const [newHowTo, setNewHowTo] = useState("");
  const [newWhereTo, setNewWhereTo] = useState("");

  // New PDF upload form
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfTitle, setPdfTitle] = useState("");
  const [pdfCategory, setPdfCategory] = useState("fisica_pos");
  const [pdfSubtheme, setPdfSubtheme] = useState("");
  const [pdfHowTo, setPdfHowTo] = useState("");
  const [pdfWhereTo, setPdfWhereTo] = useState("");
  const [uploading, setUploading] = useState(false);

  const loadMaterials = async () => {
    const res = await api.getMaterials({
      category: selectedCat || undefined,
      kind: kindFilter || undefined,
      q: search || undefined,
    });
    setCategories(res.categories);
    setMaterials(res.materials);
  };

  useEffect(() => {
    void loadMaterials();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCat, kindFilter, search, refreshSignal]);

  const pillarForCategory = (catId: string): PillarId => {
    return categories.find((c) => c.id === catId)?.pillar ?? "pos_grad";
  };

  const handleCreateLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newUrl.trim()) return;
    await api.createMaterial({
      title: newTitle.trim(),
      category: newCategory,
      pillar: pillarForCategory(newCategory),
      subtheme: newSubtheme.trim(),
      kind: "link",
      url: newUrl.trim(),
      how_to_use: newHowTo.trim(),
      where_to_use: newWhereTo.trim(),
    });
    setNewTitle("");
    setNewUrl("");
    setNewSubtheme("");
    setNewHowTo("");
    setNewWhereTo("");
    setShowAddLink(false);
    onToast("Link adicionado à biblioteca!");
    await loadMaterials();
  };

  const handleUploadNewPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pdfFile) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", pdfFile);
      fd.append("title", pdfTitle.trim());
      fd.append("category", pdfCategory);
      fd.append("pillar", pillarForCategory(pdfCategory));
      fd.append("subtheme", pdfSubtheme.trim());
      fd.append("how_to_use", pdfHowTo.trim());
      fd.append("where_to_use", pdfWhereTo.trim());
      await api.uploadMaterialPdf(fd);
      setPdfFile(null);
      setPdfTitle("");
      setPdfSubtheme("");
      setPdfHowTo("");
      setPdfWhereTo("");
      setShowUploadPdf(false);
      onToast("PDF salvo em data/materiais/!");
      await loadMaterials();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Erro ao enviar PDF");
    } finally {
      setUploading(false);
    }
  };

  const handleQuickAttachToPlaceholder = async (matId: number, file?: File) => {
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("material_id", String(matId));
      await api.uploadMaterialPdf(fd);
      onToast("PDF anexado ao card!");
      await loadMaterials();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Erro ao anexar PDF");
    }
  };

  const handleDelete = async (mat: StudyMaterial) => {
    await api.deleteMaterial(mat.id);
    onToast(`Removido: ${mat.title}`);
    await loadMaterials();
  };

  return (
    <div className="space-y-5">
      {/* Header & Actions */}
      <div className="flex flex-col gap-4 rounded-xl border border-zinc-800/80 bg-[#111114] p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-indigo-400" />
            <h2 className="text-base font-semibold text-zinc-100">
              Biblioteca & Materiais de Estudo
            </h2>
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            Fricção zero: links gratuitos curados + seus PDFs locais + guia rápido de como estudar
            cada recurso.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setShowUploadPdf((s) => !s);
              setShowAddLink(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-400"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload PDF
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAddLink((s) => !s);
              setShowUploadPdf(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Novo Link
          </button>
        </div>
      </div>

      {/* Upload PDF Form */}
      {showUploadPdf && (
        <form
          onSubmit={(e) => void handleUploadNewPdf(e)}
          className="space-y-3 rounded-xl border border-indigo-500/30 bg-[#111114] p-5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
              Adicionar PDF Local (salvo em data/materiais/)
            </span>
            <button type="button" onClick={() => setShowUploadPdf(false)} className="text-zinc-500">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="file"
              accept="application/pdf,.pdf"
              required
              onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-300"
            />
            <input
              type="text"
              value={pdfTitle}
              onChange={(e) => setPdfTitle(e.target.value)}
              placeholder="Título (opcional, usa nome do PDF)"
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100"
            />
            <select
              value={pdfCategory}
              onChange={(e) => setPdfCategory(e.target.value)}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-200"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              value={pdfSubtheme}
              onChange={(e) => setPdfSubtheme(e.target.value)}
              placeholder="Subtema (ex.: Mecânica Clássica)"
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100"
            />
            <input
              type="text"
              value={pdfHowTo}
              onChange={(e) => setPdfHowTo(e.target.value)}
              placeholder="Como estudar com este PDF..."
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100"
            />
            <input
              type="text"
              value={pdfWhereTo}
              onChange={(e) => setPdfWhereTo(e.target.value)}
              placeholder="Onde entra na semana (ex.: Terça Física)"
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100"
            />
          </div>
          <button
            type="submit"
            disabled={!pdfFile || uploading}
            className="rounded-lg bg-indigo-500 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-400 disabled:opacity-50"
          >
            {uploading ? "Salvando PDF..." : "Salvar PDF na Biblioteca"}
          </button>
        </form>
      )}

      {/* New Link Form */}
      {showAddLink && (
        <form
          onSubmit={(e) => void handleCreateLink(e)}
          className="space-y-3 rounded-xl border border-zinc-700 bg-[#111114] p-5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
              Cadastrar Site / Recurso Gratuito
            </span>
            <button type="button" onClick={() => setShowAddLink(false)} className="text-zinc-500">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              required
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Nome do recurso"
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100"
            />
            <input
              required
              type="text"
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              placeholder="https://..."
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100"
            />
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-200"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              value={newSubtheme}
              onChange={(e) => setNewSubtheme(e.target.value)}
              placeholder="Subtema (ex.: Reading Científico)"
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100"
            />
            <input
              type="text"
              value={newHowTo}
              onChange={(e) => setNewHowTo(e.target.value)}
              placeholder="Como usar em 2 linhas..."
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100"
            />
            <input
              type="text"
              value={newWhereTo}
              onChange={(e) => setNewWhereTo(e.target.value)}
              placeholder="Dia/Bloco de uso"
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg bg-indigo-500 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-400"
          >
            Salvar Link
          </button>
        </form>
      )}

      {/* Filter Strip */}
      <div className="space-y-3 rounded-xl border border-zinc-800/80 bg-[#111114] p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2 h-3.5 w-3.5 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar material (Quanta, Tae Kim, SQLBolt, Halliday, arXiv...)"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 py-1.5 pl-8 pr-3 text-xs text-zinc-100 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div className="flex gap-1.5">
            {[
              { id: "", label: "Todos" },
              { id: "link", label: "Sites" },
              { id: "pdf", label: "PDFs" },
              { id: "placeholder", label: "Aguardando PDF" },
            ].map((k) => (
              <button
                key={k.id}
                type="button"
                onClick={() => setKindFilter(k.id)}
                className={`rounded-lg px-2.5 py-1.5 text-xs ${
                  kindFilter === k.id
                    ? "bg-zinc-200 text-zinc-950"
                    : "bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {k.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCat("")}
            className={`rounded-full px-3 py-1 text-xs ${
              selectedCat === ""
                ? "bg-indigo-500/20 text-indigo-200 ring-1 ring-indigo-500/40"
                : "bg-zinc-900 text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Todas as categorias ({materials.length})
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCat(cat.id)}
              className={`rounded-full px-3 py-1 text-xs ${
                selectedCat === cat.id
                  ? "bg-indigo-500/20 text-indigo-200 ring-1 ring-indigo-500/40"
                  : "bg-zinc-900 text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Materials Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {materials.map((m) => (
          <div
            key={m.id}
            className="flex flex-col justify-between rounded-xl border border-zinc-800/80 bg-[#111114] p-4 transition hover:border-zinc-700"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <PillarBadge pillar={m.pillar} compact />
                  <span className="inline-flex items-center gap-1 rounded bg-zinc-900 px-2 py-0.5 text-[10px] text-zinc-400">
                    {m.kind === "pdf" ? (
                      <>
                        <FileText className="h-3 w-3 text-emerald-400" />
                        PDF · Pág. {m.last_page}
                      </>
                    ) : m.kind === "placeholder" ? (
                      <>
                        <Upload className="h-3 w-3 text-amber-400" />
                        Anexar PDF
                      </>
                    ) : (
                      <>
                        <Globe className="h-3 w-3 text-indigo-400" />
                        Site / Leitura
                      </>
                    )}
                  </span>
                </div>
                <button
                  type="button"
                  title="Remover material"
                  onClick={() => void handleDelete(m)}
                  className="text-zinc-600 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <h3 className="mt-2.5 text-sm font-semibold text-zinc-100">{m.title}</h3>
              {m.subtheme && <p className="text-[11px] text-zinc-500">{m.subtheme}</p>}

              {m.how_to_use && (
                <p className="mt-2.5 rounded-lg border border-zinc-800/70 bg-zinc-950/60 p-2.5 text-xs leading-relaxed text-zinc-300">
                  {m.how_to_use}
                </p>
              )}

              {m.where_to_use && (
                <p className="mt-2 text-[11px] text-indigo-300/90">
                  <strong>Uso na rotina:</strong> {m.where_to_use}
                </p>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-zinc-800/80 pt-3">
              <button
                type="button"
                onClick={() => onOpenMaterial(m)}
                className="flex-1 rounded-lg bg-indigo-500/20 px-3 py-1.5 text-xs font-medium text-indigo-200 ring-1 ring-indigo-500/35 transition hover:bg-indigo-500/30"
              >
                {m.kind === "pdf"
                  ? "Ler PDF no App"
                  : m.kind === "placeholder"
                  ? "Abrir / Anexar PDF"
                  : "Abrir Modo Leitura"}
              </button>

              {m.kind === "placeholder" && (
                <label className="cursor-pointer rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800">
                  + PDF
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={(e) => void handleQuickAttachToPlaceholder(m.id, e.target.files?.[0])}
                    className="hidden"
                  />
                </label>
              )}

              {m.url && (
                <a
                  href={m.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Abrir no navegador"
                  className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-300 hover:border-zinc-700 hover:text-white"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
