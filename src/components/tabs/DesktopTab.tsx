import React, { useCallback, useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Archive,
  ArrowDownAZ,
  ArrowUpZA,
  CalendarClock,
  Eye,
  EyeOff,
  FileType,
  FolderKanban,
  HardDrive,
  RefreshCw,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { AppSettings, DesktopPreview, DesktopState } from "../../types";

interface DesktopTabProps {
  settings: AppSettings;
}

type DesktopSubTab = "clean" | "sort" | "folders";

export const DesktopTab: React.FC<DesktopTabProps> = ({ settings }) => {
  const availableSubTabs = useMemo(
    () =>
      [
        {
          id: "clean" as DesktopSubTab,
          label: "Clean",
          icon: EyeOff,
          enabled: settings.show_desktop_clean,
        },
        {
          id: "sort" as DesktopSubTab,
          label: "Ordenar",
          icon: ArrowDownAZ,
          enabled: settings.show_desktop_sort,
        },
        {
          id: "folders" as DesktopSubTab,
          label: "Pastas",
          icon: FolderKanban,
          enabled: settings.show_desktop_folders,
        },
      ].filter((t) => t.enabled),
    [settings.show_desktop_clean, settings.show_desktop_sort, settings.show_desktop_folders]
  );

  const initialSub = useMemo(() => {
    const def = settings.default_desktop_subtab as DesktopSubTab;
    return availableSubTabs.some((t) => t.id === def)
      ? def
      : (availableSubTabs[0]?.id ?? "clean");
  }, [settings.default_desktop_subtab, availableSubTabs]);

  const [sub, setSub] = useState<DesktopSubTab>(initialSub);
  const [keepShortcuts, setKeepShortcuts] = useState(true);
  const [desktopState, setDesktopState] = useState<DesktopState | null>(null);
  const [preview, setPreview] = useState<DesktopPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    if (availableSubTabs.length > 0 && !availableSubTabs.some((t) => t.id === sub)) {
      setSub(availableSubTabs[0].id);
    }
  }, [availableSubTabs, sub]);

  const refreshAll = useCallback(async () => {
    try {
      const [st, prev] = await Promise.all([
        invoke<DesktopState>("get_desktop_state"),
        invoke<DesktopPreview>("preview_desktop_organize", { keepShortcuts }),
      ]);
      setDesktopState(st);
      setPreview(prev);
    } catch (err) {
      setStatus(`Erro: ${String(err)}`);
    }
  }, [keepShortcuts]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const handleToggleIcons = async () => {
    const targetVisible = desktopState ? !desktopState.icons_visible : false;
    setBusy(true);
    setStatus(null);
    try {
      const next = await invoke<DesktopState>("set_desktop_icons_visible", {
        visible: targetVisible,
      });
      setDesktopState(next);
      setStatus(
        next.icons_visible
          ? "Ícones da Área de Trabalho exibidos."
          : "Modo Clean ativado — ícones ocultos na Área de Trabalho."
      );
    } catch (err) {
      setStatus(`Erro ao alternar ícones: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleArchiveClean = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const moved = await invoke<number>("archive_desktop_clean", { keepShortcuts });
      setStatus(
        moved > 0
          ? `${moved} arquivo(s) movidos para a pasta _DesktopClean.`
          : "Nenhum arquivo solto para arquivar."
      );
      await refreshAll();
    } catch (err) {
      setStatus(`Erro ao arquivar: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSort = async (by: "name" | "type" | "date" | "size", ascending: boolean, label: string) => {
    setBusy(true);
    setStatus(null);
    try {
      const next = await invoke<DesktopState>("sort_desktop_icons", { by, ascending });
      setDesktopState(next);
      setStatus(`Área de Trabalho ordenada: ${label} (sem criar pastas).`);
    } catch (err) {
      setStatus(`Erro ao ordenar: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleLayoutFlag = async (flag: "auto_arrange" | "snap_to_grid", enabled: boolean) => {
    setBusy(true);
    setStatus(null);
    try {
      const next = await invoke<DesktopState>("set_desktop_layout_flag", { flag, enabled });
      setDesktopState(next);
    } catch (err) {
      setStatus(`Erro ao alterar layout: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleOrganizeFolders = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const moved = await invoke<number>("organize_desktop", { keepShortcuts });
      setStatus(
        moved > 0
          ? `${moved} arquivo(s) organizados em pastas por categoria.`
          : "Nenhum arquivo solto para organizar."
      );
      await refreshAll();
    } catch (err) {
      setStatus(`Erro: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleUndo = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const restored = await invoke<number>("undo_desktop_organize");
      setStatus(
        restored > 0
          ? `${restored} arquivo(s) restaurados para a Área de Trabalho.`
          : "Nada para desfazer."
      );
      await refreshAll();
    } catch (err) {
      setStatus(`Erro ao desfazer: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const iconsVisible = desktopState?.icons_visible ?? true;

  return (
    <div className="flex flex-col gap-2 h-full">
      {availableSubTabs.length === 0 ? (
        <div className="flex-1 rounded-2xl bg-white/[0.03] border border-white/[0.06] p-6 flex items-center justify-center text-center text-xs text-slate-400">
          Todos os recursos de Desktop estão ocultos. Reative em Configurações &gt; Módulos.
        </div>
      ) : (
        <>
          {/* Sub-abas */}
          <div className="flex items-center gap-1.5">
            <div
              className="flex-1 grid gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.06]"
              style={{ gridTemplateColumns: `repeat(${availableSubTabs.length}, minmax(0, 1fr))` }}
            >
              {availableSubTabs.map((item) => {
                const Icon = item.icon;
                const active = sub === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSub(item.id)}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      active
                        ? "bg-sky-400/20 text-sky-200 border border-sky-300/25"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => void refreshAll()}
              className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.06] text-slate-300 cursor-pointer shrink-0"
              title="Atualizar estado da Área de Trabalho"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto icex-scroll pr-0.5 flex flex-col gap-2">
            {/* MODO CLEAN */}
            {sub === "clean" && (
              <>
                <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/[0.07] flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white">Modo Clean Visual</div>
                      <div className="text-[10.5px] text-slate-400 leading-snug mt-0.5">
                        {iconsVisible
                          ? "Ícones visíveis no momento. Oculte instantaneamente sem apagar nada."
                          : "Desktop limpo ativo — todos os ícones estão ocultos visualmente."}
                      </div>
                    </div>
                    <span
                      className={`text-[10px] font-medium px-2 py-0.5 rounded-full shrink-0 border ${
                        iconsVisible
                          ? "bg-white/6 text-slate-300 border-white/10"
                          : "bg-emerald-400/15 text-emerald-200 border-emerald-300/30"
                      }`}
                    >
                      {iconsVisible ? "Visível" : "Clean"}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggleIcons()}
                    className={`w-full py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-45 ${
                      iconsVisible
                        ? "bg-sky-400 hover:bg-sky-300 text-slate-950"
                        : "bg-emerald-400 hover:bg-emerald-300 text-slate-950"
                    }`}
                  >
                    {iconsVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    <span>{iconsVisible ? "Deixar Desktop Clean (Ocultar ícones)" : "Mostrar Ícones Novamente"}</span>
                  </button>
                </div>

                <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/[0.07] flex flex-col gap-2">
                  <div>
                    <div className="text-xs font-semibold text-white">Arquivar Soltos em Pasta Única</div>
                    <div className="text-[10.5px] text-slate-400 leading-snug mt-0.5">
                      Move arquivos soltos para <code className="text-sky-300">_DesktopClean</code> com 1 clique para zerar a bagunça.
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={keepShortcuts}
                      onChange={(e) => setKeepShortcuts(e.target.checked)}
                      className="accent-sky-400"
                    />
                    <span>Manter atalhos (.lnk / .url)</span>
                  </label>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy || !preview || preview.total_files === 0}
                      onClick={() => void handleArchiveClean()}
                      className="flex-1 py-2 px-2.5 rounded-xl bg-white/10 hover:bg-white/16 disabled:opacity-40 text-white text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Archive className="w-3.5 h-3.5 text-sky-300" />
                      <span>Limpar soltos ({preview?.total_files ?? 0})</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy || !preview?.can_undo}
                      onClick={() => void handleUndo()}
                      className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/18 disabled:opacity-35 text-slate-100 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                      title="Restaurar arquivos movidos"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Desfazer</span>
                    </button>
                  </div>
                </div>
              </>
            )}

            {/* ORDENAR NATIVO (SEM PASTAS) */}
            {sub === "sort" && (
              <>
                <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/[0.07] flex flex-col gap-2.5">
                  <div>
                    <div className="text-xs font-semibold text-white">Ordem Alfabética (sem pastas)</div>
                    <div className="text-[10.5px] text-slate-400 leading-snug mt-0.5">
                      Alinha e ordena os ícones diretamente no Desktop do Windows sem mover ou criar pastas.
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSort("name", true, "Alfabética A → Z")}
                      className="py-2.5 px-2.5 rounded-xl bg-sky-400 hover:bg-sky-300 disabled:opacity-45 text-slate-950 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ArrowDownAZ className="w-4 h-4" />
                      <span>A → Z</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSort("name", false, "Alfabética Z → A")}
                      className="py-2.5 px-2.5 rounded-xl bg-white/12 hover:bg-white/20 disabled:opacity-45 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer border border-white/10"
                    >
                      <ArrowUpZA className="w-4 h-4 text-sky-300" />
                      <span>Z → A</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSort("type", true, "Tipo de arquivo")}
                      className="py-1.5 px-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 text-[10.5px] text-slate-200 flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <FileType className="w-3 h-3 text-sky-300" />
                      <span>Por Tipo</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSort("date", false, "Mais Recentes")}
                      className="py-1.5 px-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 text-[10.5px] text-slate-200 flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <CalendarClock className="w-3 h-3 text-sky-300" />
                      <span>Recentes</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSort("size", false, "Maior Tamanho")}
                      className="py-1.5 px-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 text-[10.5px] text-slate-200 flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <HardDrive className="w-3 h-3 text-sky-300" />
                      <span>Tamanho</span>
                    </button>
                  </div>
                </div>

                <div className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.06] flex flex-col gap-1.5">
                  <div className="text-[10px] uppercase tracking-wider text-sky-300/80 font-semibold">
                    Grade do Windows
                  </div>
                  <label className="flex items-center justify-between text-[11px] text-slate-200 cursor-pointer">
                    <span>Organizar ícones automaticamente</span>
                    <input
                      type="checkbox"
                      disabled={busy}
                      checked={desktopState?.auto_arrange ?? false}
                      onChange={(e) => void handleLayoutFlag("auto_arrange", e.target.checked)}
                      className="accent-sky-400 w-3.5 h-3.5 cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between text-[11px] text-slate-200 cursor-pointer">
                    <span>Alinhar ícones à grade</span>
                    <input
                      type="checkbox"
                      disabled={busy}
                      checked={desktopState?.snap_to_grid ?? false}
                      onChange={(e) => void handleLayoutFlag("snap_to_grid", e.target.checked)}
                      className="accent-sky-400 w-3.5 h-3.5 cursor-pointer"
                    />
                  </label>
                </div>
              </>
            )}

            {/* ORGANIZAR EM PASTAS */}
            {sub === "folders" && (
              <div className="flex-1 min-h-0 flex flex-col gap-2">
                <div className="text-[10.5px] text-slate-400 truncate px-1">
                  {preview ? preview.desktop_path : "Analisando Área de Trabalho..."}
                </div>

                <label className="flex items-center gap-2 text-[11px] text-slate-300 px-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={keepShortcuts}
                    onChange={(e) => setKeepShortcuts(e.target.checked)}
                    className="accent-sky-400"
                  />
                  <span>Manter atalhos (.lnk / .url) na Área de Trabalho</span>
                </label>

                <div className="flex-1 min-h-[110px] overflow-y-auto icex-scroll grid grid-cols-2 gap-1.5 content-start pr-1">
                  {preview && preview.categories.length > 0 ? (
                    preview.categories.map((cat) => (
                      <div
                        key={cat.category}
                        className="p-2 rounded-xl bg-white/[0.04] border border-white/[0.06]"
                      >
                        <div className="flex items-center justify-between text-xs font-semibold text-white">
                          <span>{cat.category}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-sky-400/20 text-sky-200">
                            {cat.count}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 truncate mt-1">
                          {cat.sample_files.join(", ")}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="col-span-2 text-xs text-slate-400 text-center py-6 bg-white/[0.03] rounded-2xl border border-white/[0.05]">
                      Área de Trabalho já está limpa! Nenhum arquivo solto encontrado.
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={busy || !preview || preview.total_files === 0}
                    onClick={() => void handleOrganizeFolders()}
                    className="flex-1 py-2 rounded-xl bg-sky-400 hover:bg-sky-300 disabled:opacity-40 text-slate-950 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Organizar em Pastas ({preview?.total_files ?? 0})</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy || !preview?.can_undo}
                    onClick={() => void handleUndo()}
                    className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/18 disabled:opacity-35 text-slate-100 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                    title="Restaurar arquivos para o local original"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Desfazer</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {status && (
            <div className="text-[10.5px] text-sky-200 bg-sky-500/12 border border-sky-400/20 rounded-xl px-2.5 py-1.5">
              {status}
            </div>
          )}
        </>
      )}
    </div>
  );
};
