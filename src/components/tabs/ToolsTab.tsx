import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Check,
  ClipboardList,
  Copy,
  FolderKanban,
  ListTodo,
  Mic,
  MicOff,
  NotebookPen,
  Pin,
  PinOff,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { AppSettings, ClipboardItem, DesktopPreview } from "../../types";

interface ToolsTabProps {
  settings: AppSettings;
  clipboardHistory: ClipboardItem[];
  onChangeClipboardHistory: (next: ClipboardItem[]) => void;
  onSaveDictationAsNote: (text: string) => void;
  onSaveDictationAsTask: (text: string) => void;
  onDictationListeningChange: (listening: boolean) => void;
}

type ToolSubTab = "clipboard" | "desktop" | "dictation";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const ToolsTab: React.FC<ToolsTabProps> = ({
  settings,
  clipboardHistory,
  onChangeClipboardHistory,
  onSaveDictationAsNote,
  onSaveDictationAsTask,
  onDictationListeningChange,
}) => {
  const clipboardMonitorEnabled = settings.clipboard_monitor_enabled;
  const availableSubTabs = useMemo(
    () =>
      [
        { id: "clipboard" as ToolSubTab, label: "Clipboard", icon: ClipboardList, enabled: settings.show_tool_clipboard },
        { id: "desktop" as ToolSubTab, label: "Desktop", icon: FolderKanban, enabled: settings.show_tool_desktop },
        { id: "dictation" as ToolSubTab, label: "Voz / Ditado", icon: Mic, enabled: settings.show_tool_dictation },
      ].filter((item) => item.enabled),
    [settings.show_tool_clipboard, settings.show_tool_desktop, settings.show_tool_dictation]
  );

  const initialSub = useMemo(() => {
    const def = settings.default_tool_subtab as ToolSubTab;
    return availableSubTabs.some((t) => t.id === def)
      ? def
      : (availableSubTabs[0]?.id ?? "clipboard");
  }, [settings.default_tool_subtab, availableSubTabs]);

  const [sub, setSub] = useState<ToolSubTab>(initialSub);

  useEffect(() => {
    if (availableSubTabs.length > 0 && !availableSubTabs.some((t) => t.id === sub)) {
      setSub(availableSubTabs[0].id);
    }
  }, [availableSubTabs, sub]);

  // Clipboard
  const [clipSearch, setClipSearch] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Desktop Organizer
  const [keepShortcuts, setKeepShortcuts] = useState(true);
  const [preview, setPreview] = useState<DesktopPreview | null>(null);
  const [desktopBusy, setDesktopBusy] = useState(false);
  const [desktopStatus, setDesktopStatus] = useState<string | null>(null);

  // Ditado por Voz
  const [dictationText, setDictationText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [listening, setListening] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [dictCopied, setDictCopied] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const loadDesktopPreview = useCallback(async () => {
    try {
      const res = await invoke<DesktopPreview>("preview_desktop_organize", {
        keepShortcuts,
      });
      setPreview(res);
    } catch (err) {
      setDesktopStatus(String(err));
    }
  }, [keepShortcuts]);

  useEffect(() => {
    if (sub === "desktop") {
      void loadDesktopPreview();
    }
  }, [sub, loadDesktopPreview]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignora
        }
      }
      onDictationListeningChange(false);
    };
  }, [onDictationListeningChange]);

  const handleCopyClip = async (item: ClipboardItem) => {
    try {
      await invoke("set_clipboard_text", { text: item.text });
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      void navigator.clipboard.writeText(item.text);
    }
  };

  const handleOrganizeDesktop = async () => {
    setDesktopBusy(true);
    setDesktopStatus(null);
    try {
      const moved = await invoke<number>("organize_desktop", { keepShortcuts });
      setDesktopStatus(
        moved > 0
          ? `${moved} arquivo(s) organizados em pastas por categoria.`
          : "Nenhum arquivo solto para organizar."
      );
      await loadDesktopPreview();
    } catch (err) {
      setDesktopStatus(`Erro: ${String(err)}`);
    } finally {
      setDesktopBusy(false);
    }
  };

  const handleUndoDesktop = async () => {
    setDesktopBusy(true);
    setDesktopStatus(null);
    try {
      const restored = await invoke<number>("undo_desktop_organize");
      setDesktopStatus(
        restored > 0
          ? `${restored} arquivo(s) restaurados para a Área de Trabalho.`
          : "Nada para desfazer."
      );
      await loadDesktopPreview();
    } catch (err) {
      setDesktopStatus(`Erro ao desfazer: ${String(err)}`);
    } finally {
      setDesktopBusy(false);
    }
  };

  const toggleDictation = () => {
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignora
      }
      setListening(false);
      onDictationListeningChange(false);
      setInterimText("");
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) {
      setSpeechError("Reconhecimento de fala indisponível neste WebView2.");
      return;
    }

    setSpeechError(null);
    const rec = new Rec();
    rec.lang = "pt-BR";
    rec.continuous = true;
    rec.interimResults = true;

    rec.onresult = (ev) => {
      let finalChunk = "";
      let interimChunk = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        const txt = res[0]?.transcript ?? "";
        if (res.isFinal) {
          finalChunk += txt + " ";
        } else {
          interimChunk += txt;
        }
      }
      if (finalChunk.trim()) {
        setDictationText((prev) => (prev ? `${prev.trimEnd()} ${finalChunk.trim()}` : finalChunk.trim()));
      }
      setInterimText(interimChunk);
    };

    rec.onerror = (ev) => {
      const code = ev.error ?? "erro";
      if (code === "not-allowed") {
        setSpeechError("Permissão de microfone negada no Windows.");
      } else if (code !== "aborted") {
        setSpeechError(`Erro no ditado: ${code}`);
      }
      setListening(false);
      onDictationListeningChange(false);
      setInterimText("");
    };

    rec.onend = () => {
      setListening(false);
      onDictationListeningChange(false);
      setInterimText("");
    };

    try {
      rec.start();
      recognitionRef.current = rec;
      setListening(true);
      onDictationListeningChange(true);
    } catch (err) {
      setSpeechError(`Não foi possível iniciar o microfone: ${String(err)}`);
      setListening(false);
      onDictationListeningChange(false);
    }
  };

  const filteredClips = [...clipboardHistory]
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.copied_at - a.copied_at)
    .filter((c) => c.text.toLowerCase().includes(clipSearch.trim().toLowerCase()));

  return (
    <div className="flex flex-col gap-2.5 h-full">
      {availableSubTabs.length === 0 ? (
        <div className="flex-1 rounded-2xl bg-white/[0.03] border border-white/[0.06] p-6 flex items-center justify-center text-center text-xs text-slate-400">
          Todas as ferramentas estão ocultas. Reative em Configurações &gt; Módulos.
        </div>
      ) : (
        <>
          {/* Sub-abas */}
          <div
            className="grid gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.06]"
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
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

      {/* Clipboard */}
      {sub === "clipboard" && (
        <div className="flex-1 min-h-0 flex flex-col gap-2">
          <div className="flex items-center gap-1.5">
            <div className="flex-1 relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={clipSearch}
                onChange={(e) => setClipSearch(e.target.value)}
                placeholder="Buscar no histórico..."
                className="w-full bg-white/[0.06] border border-white/10 rounded-xl pl-8 pr-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400/60"
              />
            </div>
            {clipboardHistory.some((c) => !c.pinned) && (
              <button
                type="button"
                onClick={() => onChangeClipboardHistory(clipboardHistory.filter((c) => c.pinned))}
                className="px-2.5 py-1.5 rounded-xl bg-white/6 hover:bg-white/12 text-[10.5px] text-slate-300 cursor-pointer shrink-0"
              >
                Limpar
              </button>
            )}
          </div>

          {!clipboardMonitorEnabled && (
            <div className="text-[10.5px] text-amber-300 bg-amber-500/10 border border-amber-400/20 rounded-xl px-2.5 py-1.5">
              Monitor da área de transferência pausado em Configurações.
            </div>
          )}

          <div className="flex-1 min-h-0 overflow-y-auto icex-scroll flex flex-col gap-1.5 pr-1">
            {filteredClips.length === 0 ? (
              <div className="text-xs text-slate-500 text-center py-8">
                {clipboardHistory.length === 0
                  ? "Copie qualquer texto no Windows para aparecer aqui."
                  : "Nenhum item encontrado para essa busca."}
              </div>
            ) : (
              filteredClips.map((item) => (
                <div
                  key={item.id}
                  className="p-2 rounded-xl bg-white/[0.04] border border-white/[0.06] flex items-start justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => void handleCopyClip(item)}
                    className="flex-1 min-w-0 text-left cursor-pointer"
                    title="Clique para copiar"
                  >
                    <div className="text-[11px] text-slate-100 line-clamp-2 break-words leading-snug">
                      {item.text}
                    </div>
                    <div className="text-[9.5px] text-slate-500 mt-1">
                      {new Date(item.copied_at).toLocaleTimeString("pt-BR", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                      {item.pinned ? " • Fixado" : ""}
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopyClip(item)}
                      className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-sky-300 cursor-pointer"
                      title="Copiar"
                    >
                      {copiedId === item.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeClipboardHistory(
                          clipboardHistory.map((c) =>
                            c.id === item.id ? { ...c, pinned: !c.pinned } : c
                          )
                        )
                      }
                      className={`p-1 rounded-lg hover:bg-white/10 cursor-pointer ${
                        item.pinned ? "text-amber-300" : "text-slate-400 hover:text-white"
                      }`}
                      title={item.pinned ? "Desafixar" : "Fixar"}
                    >
                      {item.pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeClipboardHistory(clipboardHistory.filter((c) => c.id !== item.id))
                      }
                      className="p-1 rounded-lg hover:bg-white/10 text-slate-500 hover:text-rose-400 cursor-pointer"
                      title="Remover"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Organizador do Desktop */}
      {sub === "desktop" && (
        <div className="flex-1 min-h-0 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="text-[10.5px] text-slate-400 truncate">
              {preview ? preview.desktop_path : "Analisando Área de Trabalho..."}
            </div>
            <button
              type="button"
              onClick={() => void loadDesktopPreview()}
              className="p-1 rounded-lg bg-white/8 hover:bg-white/15 text-slate-300 cursor-pointer shrink-0"
              title="Atualizar preview"
            >
              <RefreshCw className="w-3 h-3" />
            </button>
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

          <div className="flex-1 min-h-0 overflow-y-auto icex-scroll grid grid-cols-2 gap-1.5 content-start pr-1">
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
              <div className="col-span-2 text-xs text-slate-400 text-center py-8 bg-white/[0.03] rounded-2xl border border-white/[0.05]">
                Área de Trabalho já está limpa! Nenhum arquivo solto encontrado.
              </div>
            )}
          </div>

          {desktopStatus && (
            <div className="text-[11px] text-sky-200 bg-sky-500/12 border border-sky-400/20 rounded-xl px-2.5 py-1.5">
              {desktopStatus}
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={desktopBusy || !preview || preview.total_files === 0}
              onClick={() => void handleOrganizeDesktop()}
              className="flex-1 py-2 rounded-xl bg-sky-400 hover:bg-sky-300 disabled:opacity-40 text-slate-950 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Organizar ({preview?.total_files ?? 0})</span>
            </button>
            <button
              type="button"
              disabled={desktopBusy || !preview?.can_undo}
              onClick={() => void handleUndoDesktop()}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/18 disabled:opacity-35 text-slate-100 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              title="Restaurar arquivos para o local original"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Desfazer</span>
            </button>
          </div>
        </div>
      )}

      {/* Ditado por Voz */}
      {sub === "dictation" && (
        <div className="flex-1 min-h-0 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={toggleDictation}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                listening
                  ? "bg-rose-500 hover:bg-rose-400 text-white"
                  : "bg-sky-400 hover:bg-sky-300 text-slate-950"
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              <span>{listening ? "Parar ditado (Ouvindo...)" : "Iniciar ditado (pt-BR)"}</span>
            </button>
          </div>

          {speechError && (
            <div className="text-[10.5px] text-rose-200 bg-rose-500/15 border border-rose-400/25 rounded-xl px-2.5 py-1.5">
              {speechError}
            </div>
          )}

          <textarea
            value={interimText ? `${dictationText} ${interimText}`.trim() : dictationText}
            onChange={(e) => setDictationText(e.target.value)}
            placeholder="Fale no microfone ou edite o texto transcrito aqui..."
            className="flex-1 w-full rounded-2xl bg-white/[0.04] border border-white/[0.08] p-3 text-xs text-slate-100 placeholder:text-slate-500 resize-none focus:outline-none focus:border-sky-400/50 icex-scroll leading-relaxed"
          />

          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              disabled={!dictationText.trim()}
              onClick={() => {
                void invoke("set_clipboard_text", { text: dictationText.trim() }).catch(() => {
                  void navigator.clipboard.writeText(dictationText.trim());
                });
                setDictCopied(true);
                setTimeout(() => setDictCopied(false), 1500);
              }}
              className="py-1.5 rounded-xl bg-white/8 hover:bg-white/15 disabled:opacity-35 text-[11px] text-slate-200 flex items-center justify-center gap-1 cursor-pointer"
            >
              {dictCopied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>Copiar</span>
            </button>
            <button
              type="button"
              disabled={!dictationText.trim()}
              onClick={() => onSaveDictationAsNote(dictationText.trim())}
              className="py-1.5 rounded-xl bg-white/8 hover:bg-white/15 disabled:opacity-35 text-[11px] text-sky-200 flex items-center justify-center gap-1 cursor-pointer"
            >
              <NotebookPen className="w-3 h-3" />
              <span>Nota</span>
            </button>
            <button
              type="button"
              disabled={!dictationText.trim()}
              onClick={() => onSaveDictationAsTask(dictationText.trim())}
              className="py-1.5 rounded-xl bg-white/8 hover:bg-white/15 disabled:opacity-35 text-[11px] text-emerald-200 flex items-center justify-center gap-1 cursor-pointer"
            >
              <ListTodo className="w-3 h-3" />
              <span>Tarefa</span>
            </button>
            <button
              type="button"
              disabled={!dictationText && !interimText}
              onClick={() => {
                setDictationText("");
                setInterimText("");
              }}
              className="py-1.5 rounded-xl bg-white/6 hover:bg-white/12 disabled:opacity-35 text-[11px] text-slate-400 cursor-pointer"
            >
              Limpar
            </button>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};
