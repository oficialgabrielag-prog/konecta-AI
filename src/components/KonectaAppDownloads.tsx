import React, { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  Download,
  Upload,
  Smartphone,
  ShieldCheck,
  CheckCircle,
  AlertCircle,
  FileText,
  Clock,
  Archive,
  RefreshCw,
  Loader2,
  Trash2,
  Eye
} from "lucide-react";
import { downloadFileSecurely } from "../lib/fileDownload";
import { ModernPublishProgressModal } from "./ModernPublishProgressModal";
import { usePWAInstall } from "../hooks/usePWA";

const BUCKET = "konecta-apk";
const MAX_SIZE = 50 * 1024 * 1024;

export type Release = {
  id: string;
  version: string;
  version_code: number;
  title: string;
  release_notes: string;
  storage_bucket: string;
  storage_path: string;
  file_name: string;
  file_size_bytes: number | null;
  status: "draft" | "published" | "retired";
  is_mandatory: boolean;
  published_at: string | null;
  created_at?: string;
};

type Props = {
  supabase: SupabaseClient;
};

export function KonectaApkAdmin({ supabase }: Props) {
  const [releases, setReleases] = useState<Release[]>([]);
  const [version, setVersion] = useState("");
  const [versionCode, setVersionCode] = useState("");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [mandatory, setMandatory] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  async function loadReleases() {
    try {
      const { data, error } = await supabase
        .from("app_releases")
        .select("*")
        .order("version_code", { ascending: false });

      if (error) {
        setMessage({ text: error.message, type: "error" });
        return;
      }
      setReleases((data || []) as Release[]);
    } catch (err: any) {
      setMessage({ text: err.message || "Erro ao consultar versões.", type: "error" });
    }
  }

  useEffect(() => {
    void loadReleases();
  }, []);

  async function uploadApk(e: React.FormEvent) {
    e.preventDefault();

    if (!file || !version.trim() || !versionCode) {
      setMessage({ text: "Preencha a versão e selecione o APK.", type: "error" });
      return;
    }

    if (!file.name.toLowerCase().endsWith(".apk")) {
      setMessage({ text: "Selecione um ficheiro APK válido.", type: "error" });
      return;
    }

    if (file.size > MAX_SIZE) {
      setMessage({ text: "O APK ultrapassa o limite de 50 MB.", type: "error" });
      return;
    }

    const code = Number(versionCode);
    if (!Number.isInteger(code) || code <= 0) {
      setMessage({ text: "Número de versão inválido.", type: "error" });
      return;
    }

    setLoading(true);
    setMessage(null);

    const path = `android/${code}-${crypto.randomUUID()}.apk`;

    try {
      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(path, file, {
          contentType: "application/vnd.android.package-archive",
          upsert: false
        });

      if (uploadError) throw uploadError;

      const { error: insertError } = await supabase
        .from("app_releases")
        .insert({
          platform: "android",
          version: version.trim(),
          version_code: code,
          title: "KONECTA para Android",
          release_notes: notes,
          storage_bucket: BUCKET,
          storage_path: path,
          file_name: file.name,
          file_size_bytes: file.size,
          status: "draft",
          is_mandatory: mandatory
        });

      if (insertError) {
        await supabase.storage.from(BUCKET).remove([path]);
        throw insertError;
      }

      setVersion("");
      setVersionCode("");
      setNotes("");
      setFile(null);
      setMandatory(false);
      setMessage({ text: "APK carregado como rascunho com sucesso.", type: "success" });
      await loadReleases();
    } catch (error: any) {
      setMessage({ text: error.message || "Erro ao carregar APK.", type: "error" });
    } finally {
      setLoading(false);
    }
  }

  async function publishRelease(id: string) {
    setLoading(true);
    setMessage(null);

    const { error } = await supabase
      .from("app_releases")
      .update({
        status: "published",
        published_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq("id", id);

    setLoading(false);

    if (error) {
      setMessage({ text: error.message, type: "error" });
      return;
    }

    setMessage({ text: "Nova versão publicada com sucesso!", type: "success" });
    await loadReleases();
  }

  async function retireRelease(id: string) {
    const { error } = await supabase
      .from("app_releases")
      .update({
        status: "retired",
        updated_at: new Date().toISOString()
      })
      .eq("id", id);

    if (error) {
      setMessage({ text: error.message, type: "error" });
      return;
    }

    setMessage({ text: "Versão retirada de distribuição.", type: "success" });
    await loadReleases();
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-[#E4E6EB] p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[#1877F2] font-bold text-xs uppercase tracking-wider mb-1">
            <Smartphone size={16} />
            <span>Distribuição Mobile</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#1C1E21] tracking-tight">
            Gestão da Aplicação Android
          </h2>
          <p className="text-xs sm:text-sm text-[#65676B] mt-1">
            Publicação e distribuição oficial do ficheiro APK KONECTA para dispositivos Android.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadReleases()}
          className="self-start sm:self-auto px-4 py-2 rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[#1C1E21] text-xs font-semibold flex items-center gap-1.5 transition-colors"
        >
          <RefreshCw size={14} />
          <span>Atualizar lista</span>
        </button>
      </div>

      {/* Upload Form */}
      <div className="bg-white rounded-2xl border border-[#E4E6EB] p-5 sm:p-6 shadow-xs">
        <h3 className="text-base font-bold text-[#1C1E21] mb-4 flex items-center gap-2">
          <Upload size={18} className="text-[#1877F2]" />
          <span>Carregar Nova Versão do APK</span>
        </h3>

        <form onSubmit={uploadApk} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#1C1E21] mb-1.5">
                Nome da Versão (ex: 1.0.0) <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={version}
                onChange={e => setVersion(e.target.value)}
                placeholder="1.0.0"
                required
                className="w-full h-11 px-3.5 bg-white border border-[#E4E6EB] rounded-xl text-sm text-[#1C1E21] focus:ring-2 focus:ring-[#1877F2]/30 focus:border-[#1877F2] outline-none transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1C1E21] mb-1.5">
                Código de Versão (número incremental) <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                min="1"
                value={versionCode}
                onChange={e => setVersionCode(e.target.value)}
                placeholder="1"
                required
                className="w-full h-11 px-3.5 bg-white border border-[#E4E6EB] rounded-xl text-sm text-[#1C1E21] focus:ring-2 focus:ring-[#1877F2]/30 focus:border-[#1877F2] outline-none transition-all"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1E21] mb-1.5">
              Notas da Versão / Novidades
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Descreva as novas funcionalidades, melhorias de desempenho e correções..."
              className="w-full p-3 bg-white border border-[#E4E6EB] rounded-xl text-sm text-[#1C1E21] focus:ring-2 focus:ring-[#1877F2]/30 focus:border-[#1877F2] outline-none transition-all resize-y"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1E21] mb-1.5">
              Ficheiro APK (Máx. 50 MB) <span className="text-red-500">*</span>
            </label>
            <input
              type="file"
              accept=".apk,application/vnd.android.package-archive"
              onChange={e => setFile(e.target.files?.[0] || null)}
              required
              className="w-full text-xs text-[#65676B] file:mr-3 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#E7F3FF] file:text-[#1877F2] hover:file:bg-[#1877F2] hover:file:text-white file:transition-colors file:cursor-pointer border border-[#E4E6EB] rounded-xl p-2"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="mandatory_chk"
              checked={mandatory}
              onChange={e => setMandatory(e.target.checked)}
              className="w-4 h-4 rounded text-[#1877F2] focus:ring-[#1877F2] border-gray-300 cursor-pointer"
            />
            <label htmlFor="mandatory_chk" className="text-xs font-semibold text-[#1C1E21] cursor-pointer">
              Atualização obrigatória para utilizadores da versão anterior
            </label>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-2.5 bg-[#1877F2] hover:bg-[#0866D1] text-white rounded-xl text-sm font-bold flex items-center gap-2 disabled:opacity-50 transition-all cursor-pointer shadow-xs"
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>A processar envio...</span>
                </>
              ) : (
                <>
                  <Upload size={16} />
                  <span>Carregar APK</span>
                </>
              )}
            </button>
          </div>
        </form>

        {message && (
          <div
            className={`mt-4 p-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
              message.type === "success"
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : "bg-rose-50 text-rose-800 border border-rose-200"
            }`}
          >
            {message.type === "success" ? <CheckCircle size={16} /> : <AlertCircle size={16} />}
            <span>{message.text}</span>
          </div>
        )}
      </div>

      {/* Releases List */}
      <div className="bg-white rounded-2xl border border-[#E4E6EB] p-5 sm:p-6 shadow-xs">
        <h3 className="text-base font-bold text-[#1C1E21] mb-4 flex items-center justify-between">
          <span>Versões Registadas da KONECTA ({releases.length})</span>
        </h3>

        {releases.length === 0 ? (
          <div className="text-center py-8 text-xs text-[#65676B]">
            Nenhuma versão de APK enviada até ao momento.
          </div>
        ) : (
          <div className="space-y-3">
            {releases.map(release => {
              const isPublished = release.status === "published";
              const isDraft = release.status === "draft";
              return (
                <article
                  key={release.id}
                  className="p-4 rounded-xl border border-[#E4E6EB] hover:border-[#1877F2]/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#FDFDFD]"
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-sm font-bold text-[#1C1E21]">
                        Versão {release.version} (Build #{release.version_code})
                      </h4>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                          isPublished
                            ? "bg-emerald-100 text-emerald-800"
                            : isDraft
                            ? "bg-amber-100 text-amber-800"
                            : "bg-gray-100 text-gray-700"
                        }`}
                      >
                        {isPublished ? "Publicada" : isDraft ? "Rascunho" : "Retirada"}
                      </span>
                      {release.is_mandatory && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-rose-100 text-rose-800">
                          Obrigatória
                        </span>
                      )}
                    </div>

                    {release.release_notes && (
                      <p className="text-xs text-[#65676B] line-clamp-2">
                        {release.release_notes}
                      </p>
                    )}

                    <div className="flex items-center gap-3 text-[11px] text-[#8A8D91] pt-1">
                      <span>Ficheiro: {release.file_name}</span>
                      <span>·</span>
                      <span>
                        {release.file_size_bytes
                          ? (release.file_size_bytes / 1048576).toFixed(2) + " MB"
                          : "Tamanho não informado"}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 pt-2 sm:pt-0">
                    {release.status === "draft" && (
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => publishRelease(release.id)}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer"
                      >
                        Publicar Versão
                      </button>
                    )}

                    {release.status === "published" && (
                      <button
                        type="button"
                        onClick={() => retireRelease(release.id)}
                        className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Retirar Versão
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <ModernPublishProgressModal
        isOpen={loading}
        subtitle="A enviar e publicar versão da app Android."
      />
    </div>
  );
}

const APK_DOWNLOAD_URL = "https://github.com/oficialgabrielag-prog/konecta-online-ao/releases/download/v1.0.0/app-universal-release.apk";

export function KonectaApkDownload(_props: Props) {
  const { isRunningInRealApp, isNativeAppInstalled, isRunningShortcut } = usePWAInstall();
  const isRealAppPresent = isRunningInRealApp || isNativeAppInstalled;

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 space-y-6">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B1F44] via-[#123B83] to-[#1877F2] p-6 text-white shadow-xl sm:p-8">
        <div className="absolute -right-12 -top-12 h-48 w-48 rounded-full bg-white/10 blur-3xl" aria-hidden="true" />
        <div className="relative z-10 space-y-5">
          <div className="flex items-center gap-4">
            <img src="/icon-192.png" alt="KONECTA App" className="h-16 w-16 shrink-0 rounded-2xl border border-white/20 bg-[#0B1E3B] object-cover shadow-lg sm:h-20 sm:w-20" />
            <div className="min-w-0 space-y-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#E7F3FF]">
                <Smartphone size={14} /> App oficial Android
              </span>
              <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">KONECTA para Android</h1>
              <p className="text-xs font-medium text-blue-100 sm:text-sm">Ideias que unem. Pessoas que realizam.</p>
            </div>
          </div>
          {isRealAppPresent && (
            <div className="flex items-start gap-3 rounded-2xl border border-emerald-300/35 bg-emerald-500/20 p-3.5 text-left">
              <CheckCircle size={20} className="mt-0.5 shrink-0 text-emerald-300" />
              <div className="space-y-0.5 text-xs">
                <p className="text-sm font-bold text-white">A aplicação KONECTA já está instalada</p>
                <p className="leading-relaxed text-emerald-100">{isRunningInRealApp ? "Estás a utilizar a aplicação nativa oficial KONECTA." : "Este dispositivo já tem a aplicação oficial KONECTA instalada."}</p>
              </div>
            </div>
          )}
          {!isRealAppPresent && isRunningShortcut && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-300/35 bg-amber-500/20 p-3.5 text-left">
              <AlertCircle size={20} className="mt-0.5 shrink-0 text-amber-300" />
              <div className="space-y-0.5 text-xs">
                <p className="text-sm font-bold text-white">Estás a usar um atalho do navegador</p>
                <p className="leading-relaxed text-amber-100">O atalho Web não substitui a aplicação Android. Instala a aplicação oficial para uma experiência mais completa.</p>
              </div>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 text-xs text-blue-100">
            <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1.5">Versão 1.0.0</span>
            <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1.5">APK Universal</span>
            <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1.5"><ShieldCheck size={13} className="mr-1 inline text-emerald-300" /> Android</span>
          </div>
          <div className="space-y-2">
            <h2 className="text-lg font-extrabold leading-tight sm:text-xl">Mais KONECTA, directamente no teu telemóvel.</h2>
            <p className="max-w-xl text-sm leading-relaxed text-blue-100">A aplicação Android oferece uma experiência mais completa e optimizada para conversas, chamadas, vídeos, música, biblioteca digital e restantes funcionalidades da plataforma.</p>
          </div>
          <a href={APK_DOWNLOAD_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-white px-6 py-4 text-sm font-extrabold text-[#123B83] shadow-lg transition hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:w-auto">
            <Download size={19} /> Baixar APK Universal v1.0.0 <span aria-hidden="true">↗</span>
          </a>
          <p className="text-center text-[11px] text-blue-100/80 sm:text-left">Download oficial • GitHub Releases • Android</p>
        </div>
      </section>
      <section className="space-y-3 rounded-2xl border border-[#E4E6EB] bg-white p-5 shadow-xs sm:p-6">
        <h3 className="flex items-center gap-2 text-sm font-bold text-[#1C1E21]"><FileText size={16} className="text-[#1877F2]" /> Instruções de instalação</h3>
        <ol className="list-inside list-decimal space-y-2 text-xs leading-relaxed text-[#65676B]">
          <li>Toca em <strong>Baixar APK Universal v1.0.0</strong> para abrir o download oficial.</li>
          <li>Quando terminar, abre o ficheiro APK através das notificações ou da pasta Transferências.</li>
          <li>Se o Android pedir autorização para instalar aplicações desta origem, concede a permissão.</li>
          <li>Conclui a instalação e abre a KONECTA para acederes à experiência Android.</li>
        </ol>
      </section>
    </div>
  );
}
