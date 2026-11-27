import React, { useEffect, useState } from "react";
import {
  BookOpen,
  ExternalLink,
  FileText,
  Globe,
  Maximize2,
  Minimize2,
  Save,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { api } from "../api/client";
import type { ReaderArticleResponse, StudyMaterial } from "../types";
import { PillarBadge } from "./PillarBadge";

interface MaterialViewerModalProps {
  material: StudyMaterial;
  onClose: () => void;
  onUpdated: (updated: StudyMaterial) => void;
  onToast: (msg: string) => void;
}

export const MaterialViewerModal: React.FC<MaterialViewerModalProps> = ({
  material,
  onClose,
  onUpdated,
  onToast,
}) => {
  const [mat, setMat] = useState<StudyMaterial>(material);
  const [fullScreen, setFullScreen] = useState(false);
  const [linkTab, setLinkTab] = useState<"reader" | "iframe" | "notes">("reader");
  const [targetUrl, setTargetUrl] = useState(material.url || "");
  const [readerLoading, setReaderLoading] = useState(false);
  const [article, setArticle] = useState<ReaderArticleResponse | null>(null);
  const [manualText, setManualText] = useState("");
  const [showManualPaste, setShowManualPaste] = useState(false);
  const [lastPage, setLastPage] = useState<number>(material.last_page || 1);
  const [quickNote, setQuickNote] = useState<string>(material.quick_note || "");
  const [howToUse, setHowToUse] = useState<string>(material.how_to_use || "");
  const [whereToUse, setWhereToUse] = useState<string>(material.where_to_use || "");
  const [uploading, setUploading] = useState(false);
  const [savingMeta, setSavingMeta] = useState(false);

  useEffect(() => {
    setMat(material);
    setTargetUrl(material.url || "");
    setLastPage(material.last_page || 1);
    setQuickNote(material.quick_note || "");
    setHowToUse(material.how_to_use || "");
    setWhereToUse(material.where_to_use || "");
    setArticle(null);
    setShowManualPaste(false);
    setLinkTab("reader");
  }, [material]);

  const handleExtractReader = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!targetUrl.trim()) return;
    setReaderLoading(true);
    try {
      const res = await api.extractReaderArticle(targetUrl.trim());
      setArticle(res);
      if (res.blocked) {
        setShowManualPaste(true);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Erro ao extrair artigo");
    } finally {
      setReaderLoading(false);
    }
  };

  const handleSaveNotes = async () => {
    setSavingMeta(true);
    try {
      const updated = await api.updateMaterial(mat.id, {
        last_page: Math.max(1, lastPage),
        quick_note: quickNote,
        how_to_use: howToUse,
        where_to_use: whereToUse,
      });
      setMat(updated);
      onUpdated(updated);
      onToast("Progresso e notas salvos!");
    } finally {
      setSavingMeta(false);
    }
  };

  const handleAttachPdf = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("material_id", String(mat.id));
      const updated = await api.uploadMaterialPdf(fd);
      setMat(updated);
      onUpdated(updated);
      onToast("PDF anexado e pronto para leitura!");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Falha no upload do PDF");
    } finally {
      setUploading(false);
    }
  };

  const pastedParagraphs = manualText
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-5">
      <div
        className={`flex flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-[#0d0d11] shadow-2xl transition-all ${
          fullScreen ? "h-[96vh] w-[98vw]" : "h-[88vh] w-full max-w-5xl"
        }`}
      >
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 bg-[#111114] px-5 py-3.5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <PillarBadge pillar={mat.pillar} compact />
              {mat.subtheme && <span className="text-[11px] text-zinc-500">{mat.subtheme}</span>}
              {mat.where_to_use && (
                <span className="rounded bg-zinc-800/80 px-2 py-0.5 text-[10px] text-zinc-400">
                  {mat.where_to_use}
                </span>
              )}
            </div>
            <h2 className="mt-1 truncate text-base font-semibold text-zinc-100">{mat.title}</h2>
          </div>

          <div className="flex items-center gap-2">
            {mat.url && (
              <a
                href={targetUrl || mat.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-indigo-500/50 hover:text-indigo-200"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Abrir no navegador
              </a>
            )}
            <button
              type="button"
              title={fullScreen ? "Reduzir janela" : "Tela cheia"}
              onClick={() => setFullScreen((f) => !f)}
              className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-400 hover:text-zinc-200"
            >
              {fullScreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-400 hover:text-zinc-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* How-to-use actionable banner (anti-ADHD paralysis) */}
        {mat.how_to_use && (
          <div className="flex items-start gap-2.5 border-b border-zinc-800/80 bg-indigo-500/10 px-5 py-2.5 text-xs text-indigo-200">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-400" />
            <p className="leading-relaxed">
              <strong className="font-semibold">Como estudar agora:</strong> {mat.how_to_use}
            </p>
          </div>
        )}

        {/* Body by Material Kind */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {mat.kind === "pdf" && mat.file_url ? (
            <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
              <div className="min-h-[380px] flex-1 bg-zinc-950">
                <iframe
                  title={mat.title}
                  src={`${mat.file_url}#page=${lastPage}`}
                  className="h-full w-full border-0"
                />
              </div>
              <div className="w-full space-y-4 overflow-y-auto border-t border-zinc-800 bg-[#111114] p-4 lg:w-72 lg:border-l lg:border-t-0">
                <div>
                  <label className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                    Última página lida
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={lastPage}
                    onChange={(e) => setLastPage(Math.max(1, Number(e.target.value) || 1))}
                    className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 font-mono text-sm text-zinc-100"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                    Anotação rápida / onde parei
                  </label>
                  <textarea
                    rows={5}
                    value={quickNote}
                    onChange={(e) => setQuickNote(e.target.value)}
                    placeholder="Ex.: Cap. 3 exercício 14 — faltou validar no papel..."
                    className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 p-2.5 text-xs text-zinc-200 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  disabled={savingMeta}
                  onClick={() => void handleSaveNotes()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-500 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-400"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingMeta ? "Salvando..." : "Salvar página e nota"}
                </button>
              </div>
            </div>
          ) : mat.kind === "placeholder" ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <div className="max-w-md space-y-4 rounded-2xl border border-dashed border-zinc-700 bg-[#111114] p-8">
                <FileText className="mx-auto h-10 w-10 text-indigo-400" />
                <h3 className="text-base font-semibold text-zinc-100">
                  Card pronto para o seu PDF local
                </h3>
                <p className="text-xs leading-relaxed text-zinc-400">
                  Este livro/apostila é pago ou pessoal. Anexe seu arquivo <code>.pdf</code> aqui —
                  ele ficará salvo localmente em <code>data/materiais/</code> e abrirá direto neste
                  leitor.
                </p>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-indigo-500 px-4 py-2 text-xs font-medium text-white transition hover:bg-indigo-400">
                  <Upload className="h-4 w-4" />
                  {uploading ? "Enviando PDF..." : "Selecionar arquivo .PDF"}
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    disabled={uploading}
                    onChange={(e) => void handleAttachPdf(e.target.files?.[0])}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          ) : (
            /* Smart Anti-Iframe-Block Link Viewer */
            <div className="flex min-h-0 flex-1 flex-col">
              {/* Sub-tabs */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 bg-[#111114] px-5 py-2.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setLinkTab("reader")}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                      linkTab === "reader"
                        ? "bg-indigo-500/20 text-indigo-200 ring-1 ring-indigo-500/40"
                        : "text-zinc-400 hover:bg-zinc-900"
                    }`}
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Modo Leitura (Sem Distrações)
                  </button>
                  <button
                    type="button"
                    onClick={() => setLinkTab("iframe")}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                      linkTab === "iframe"
                        ? "bg-indigo-500/20 text-indigo-200 ring-1 ring-indigo-500/40"
                        : "text-zinc-400 hover:bg-zinc-900"
                    }`}
                  >
                    <Globe className="h-3.5 w-3.5" />
                    Site Embutido (Iframe)
                  </button>
                  <button
                    type="button"
                    onClick={() => setLinkTab("notes")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                      linkTab === "notes"
                        ? "bg-indigo-500/20 text-indigo-200 ring-1 ring-indigo-500/40"
                        : "text-zinc-400 hover:bg-zinc-900"
                    }`}
                  >
                    Como Usar & Notas
                  </button>
                </div>

                <form
                  onSubmit={(e) => void handleExtractReader(e)}
                  className="flex flex-1 items-center gap-2 sm:max-w-md"
                >
                  <input
                    type="text"
                    value={targetUrl}
                    onChange={(e) => setTargetUrl(e.target.value)}
                    placeholder="Cole a URL exata de um artigo para ler aqui..."
                    className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-200 focus:border-indigo-500 focus:outline-none"
                  />
                  {linkTab === "reader" && (
                    <button
                      type="submit"
                      disabled={readerLoading}
                      className="shrink-0 rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-400 disabled:opacity-60"
                    >
                      {readerLoading ? "Extraindo..." : "Extrair Artigo"}
                    </button>
                  )}
                </form>
              </div>

              {linkTab === "reader" && (
                <div className="flex-1 overflow-y-auto px-6 py-6">
                  <div className="mx-auto max-w-3xl space-y-5">
                    {!article && !showManualPaste && (
                      <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-6 text-sm text-zinc-300">
                        <p className="font-medium text-zinc-100">
                          Leitura limpa para foco (sem anúncios ou abas extras)
                        </p>
                        <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                          1. Clique em <strong>Abrir no navegador</strong> ou navegue até um artigo
                          específico e cole a URL acima para clicar em <strong>Extrair Artigo</strong>.
                          <br />
                          2. Se o site bloquear extração automática, cole os parágrafos manualmente
                          abaixo para treinar Reading no dark mode.
                        </p>
                        <div className="mt-4 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => void handleExtractReader()}
                            className="rounded-lg bg-indigo-500 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-400"
                          >
                            Extrair página atual
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowManualPaste(true)}
                            className="rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800"
                          >
                            Colar texto manualmente
                          </button>
                        </div>
                      </div>
                    )}

                    {article && article.blocked && (
                      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200">
                        {article.message}
                      </div>
                    )}

                    {article && !article.blocked && (
                      <article className="space-y-4 rounded-xl border border-zinc-800/80 bg-[#111114] p-6">
                        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                          <h3 className="text-lg font-semibold text-zinc-50">{article.title}</h3>
                          <span className="shrink-0 font-mono text-[11px] text-zinc-400">
                            {article.word_count} palavras · ~{article.estimated_minutes}m
                          </span>
                        </div>
                        <div className="space-y-3 text-[15px] leading-relaxed text-zinc-200">
                          {article.blocks.map((b, i) =>
                            b.type === "h1" || b.type === "h2" || b.type === "h3" ? (
                              <h4 key={i} className="pt-2 text-base font-semibold text-zinc-100">
                                {b.text}
                              </h4>
                            ) : b.type === "blockquote" ? (
                              <blockquote
                                key={i}
                                className="border-l-2 border-indigo-500/60 pl-4 italic text-zinc-300"
                              >
                                {b.text}
                              </blockquote>
                            ) : (
                              <p key={i}>{b.text}</p>
                            )
                          )}
                        </div>
                      </article>
                    )}

                    {(showManualPaste || manualText.length > 0) && (
                      <div className="space-y-3 rounded-xl border border-zinc-800 bg-[#111114] p-5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-zinc-300">
                            Modo Leitura Manual (cole os 3 parágrafos aqui)
                          </span>
                          {pastedParagraphs.length > 0 && (
                            <span className="font-mono text-[11px] text-zinc-500">
                              {manualText.trim().split(/\s+/).length} palavras
                            </span>
                          )}
                        </div>
                        <textarea
                          rows={5}
                          value={manualText}
                          onChange={(e) => setManualText(e.target.value)}
                          placeholder="Cole o texto de qualquer artigo em inglês ou japonês aqui..."
                          className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-200 focus:border-indigo-500 focus:outline-none"
                        />
                        {pastedParagraphs.length > 0 && (
                          <div className="space-y-3 border-t border-zinc-800 pt-4 text-[15px] leading-relaxed text-zinc-200">
                            {pastedParagraphs.map((p, i) => (
                              <p key={i}>{p}</p>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {linkTab === "iframe" && (
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="border-b border-zinc-800 bg-zinc-950 px-5 py-2 text-[11px] text-zinc-400">
                    Alguns sites (como Quanta, GitHub ou portais de prova) bloqueiam exibição em
                    iframe por segurança (<code>X-Frame-Options</code>). Se ficar cinza ou recusar
                    conexão, use <strong>Modo Leitura</strong> ou <strong>Abrir no navegador</strong>.
                  </div>
                  <iframe
                    title={mat.title}
                    src={targetUrl || mat.url || ""}
                    className="w-full flex-1 bg-white"
                    referrerPolicy="no-referrer"
                  />
                </div>
              )}

              {linkTab === "notes" && (
                <div className="flex-1 overflow-y-auto p-6">
                  <div className="mx-auto max-w-xl space-y-4 rounded-xl border border-zinc-800 bg-[#111114] p-5">
                    <div>
                      <label className="text-xs font-medium text-zinc-300">
                        Como usar este material (2–3 linhas)
                      </label>
                      <textarea
                        rows={3}
                        value={howToUse}
                        onChange={(e) => setHowToUse(e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 p-2.5 text-xs text-zinc-200"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-zinc-300">
                        Onde entra na rotina semanal
                      </label>
                      <input
                        type="text"
                        value={whereToUse}
                        onChange={(e) => setWhereToUse(e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-zinc-300">
                        Anotação rápida / progresso
                      </label>
                      <textarea
                        rows={4}
                        value={quickNote}
                        onChange={(e) => setQuickNote(e.target.value)}
                        placeholder="Ex.: Parei no tópico de partículas は/が..."
                        className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 p-2.5 text-xs text-zinc-200"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={savingMeta}
                      onClick={() => void handleSaveNotes()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-400"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {savingMeta ? "Salvando..." : "Salvar Alterações"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
