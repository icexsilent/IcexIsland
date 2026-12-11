import React, { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  ArrowDownToLine,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  LayoutGrid,
  MapPin,
  Palette,
  Power,
  RefreshCw,
  RotateCcw,
  Search,
  Sliders,
  Sparkles,
} from "lucide-react";
import {
  AccentTheme,
  AppSettings,
  CitySearchResult,
  CollapsedStyle,
  ExpandedSize,
  IslandTab,
  MonitorInfo,
  UpdateInfo,
  UpdateProgress,
} from "../../types";

interface SettingsTabProps {
  settings: AppSettings;
  monitors: MonitorInfo[];
  appVersion: string;
  updateInfo: UpdateInfo | null;
  updateChecking: boolean;
  updateInstalling: boolean;
  updateProgress: UpdateProgress | null;
  updateError: string | null;
  openDefaultsSignal: number;
  onCheckForUpdates: () => void;
  onInstallUpdate: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onResetDefaults: () => void;
}

type SettingsSubTab = "modules" | "pill" | "island" | "defaults";

const THEME_SWATCHES: { id: AccentTheme; label: string; color: string }[] = [
  { id: "ice", label: "Gelo", color: "#7DD3FC" },
  { id: "emerald", label: "Esmeralda", color: "#34D399" },
  { id: "violet", label: "Violeta", color: "#A78BFA" },
  { id: "amber", label: "Âmbar", color: "#FBBF24" },
  { id: "rose", label: "Rosa", color: "#FB7185" },
];

const EXPANDED_SIZES: { id: ExpandedSize; label: string; hint: string }[] = [
  { id: "mini", label: "Mini", hint: "360×276" },
  { id: "compact", label: "Compacto", hint: "396×322" },
  { id: "medium", label: "Médio", hint: "436×376" },
  { id: "large", label: "Grande", hint: "476×432" },
];

export const SettingsTab: React.FC<SettingsTabProps> = ({
  settings,
  monitors,
  appVersion,
  updateInfo,
  updateChecking,
  updateInstalling,
  updateProgress,
  updateError,
  openDefaultsSignal,
  onCheckForUpdates,
  onInstallUpdate,
  onUpdateSettings,
  onResetDefaults,
}) => {
  const [sub, setSub] = useState<SettingsSubTab>("modules");

  useEffect(() => {
    if (openDefaultsSignal > 0) {
      setSub("defaults");
    }
  }, [openDefaultsSignal]);
  const [openSection, setOpenSection] = useState<string | null>("media");
  const [cityQuery, setCityQuery] = useState("");
  const [cityResults, setCityResults] = useState<CitySearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const enabledTabs = useMemo(
    () =>
      [
        { id: "media" as IslandTab, label: "Mídia", enabled: settings.enable_media },
        { id: "agenda" as IslandTab, label: "Agenda", enabled: settings.enable_agenda },
        { id: "productivity" as IslandTab, label: "Foco", enabled: settings.enable_productivity },
        { id: "wellness" as IslandTab, label: "Saúde", enabled: settings.enable_wellness },
        { id: "desktop" as IslandTab, label: "Desktop", enabled: settings.enable_desktop },
        { id: "tools" as IslandTab, label: "Ferram.", enabled: settings.enable_tools },
        { id: "system" as IslandTab, label: "Sistema", enabled: settings.enable_system },
        { id: "agents" as IslandTab, label: "Agentes", enabled: settings.enable_agents },
      ].filter((t) => t.enabled),
    [
      settings.enable_media,
      settings.enable_agenda,
      settings.enable_productivity,
      settings.enable_wellness,
      settings.enable_desktop,
      settings.enable_tools,
      settings.enable_system,
      settings.enable_agents,
    ]
  );

  const handleCitySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cityQuery.trim().length < 2) return;
    setSearching(true);
    try {
      const list = await invoke<CitySearchResult[]>("search_cities", {
        query: cityQuery.trim(),
      });
      setCityResults(list);
    } catch {
      setCityResults([]);
    } finally {
      setSearching(false);
    }
  };

  const toggleAutostart = async (checked: boolean) => {
    onUpdateSettings({ start_with_windows: checked });
    try {
      await invoke("set_autostart", { enabled: checked });
    } catch {
      // ignora erro caso registro falhe
    }
  };

  const renderToggle = (key: keyof AppSettings, label: string, disabled = false) => (
    <label
      key={String(key)}
      className={`flex items-center justify-between text-[11.5px] ${
        disabled ? "text-slate-500 cursor-not-allowed" : "text-slate-200 cursor-pointer"
      }`}
    >
      <span>{label}</span>
      <input
        type="checkbox"
        disabled={disabled}
        checked={Boolean(settings[key])}
        onChange={(e) => onUpdateSettings({ [key]: e.target.checked })}
        className="accent-sky-400 w-3.5 h-3.5 cursor-pointer disabled:opacity-40"
      />
    </label>
  );

  return (
    <div className="flex flex-col gap-2.5 h-full">
      {/* Sub-abas da Central de Configurações */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.06]">
        {[
          { id: "modules" as SettingsSubTab, label: "Módulos", icon: LayoutGrid },
          { id: "pill" as SettingsSubTab, label: "Pílula", icon: Sparkles },
          { id: "island" as SettingsSubTab, label: "Ilha", icon: Palette },
          { id: "defaults" as SettingsSubTab, label: "Padrões", icon: Sliders },
        ].map((item) => {
          const Icon = item.icon;
          const active = sub === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSub(item.id)}
              className={`py-1.5 px-1.5 rounded-lg text-[10.5px] font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                active
                  ? "bg-sky-400/20 text-sky-200 border border-sky-300/25"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Icon className="w-3 h-3 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Banner compacto quando há nova versão disponível */}
      {updateInfo?.has_update && sub !== "defaults" && (
        <div className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-between gap-2">
          <div className="min-w-0 text-[10.5px] text-emerald-100 truncate">
            <strong>v{updateInfo.latest_version}</strong> disponível no GitHub
          </div>
          <button
            type="button"
            disabled={updateInstalling || !updateInfo.download_url}
            onClick={onInstallUpdate}
            className="px-2.5 py-1 rounded-lg bg-emerald-400 hover:bg-emerald-300 disabled:opacity-50 text-slate-950 text-[10px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
          >
            <ArrowDownToLine className="w-3 h-3" />
            <span>
              {updateInstalling
                ? updateProgress?.stage === "installing"
                  ? "Instalando..."
                  : `${updateProgress?.percent ?? 0}%`
                : "Atualizar"}
            </span>
          </button>
        </div>
      )}

      {/* Conteúdo rolável */}
      <div className="flex-1 min-h-0 overflow-y-auto icex-scroll pr-1 flex flex-col gap-2">
        {sub === "modules" && (
          <>
            {/* Navegação padrão */}
            <div className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.06] flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] text-slate-200">Aba padrão ao abrir</span>
                <select
                  value={settings.default_tab}
                  onChange={(e) => onUpdateSettings({ default_tab: e.target.value })}
                  className="bg-slate-900 border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white"
                >
                  {enabledTabs.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                  <option value="settings">Configurações</option>
                </select>
              </div>
              {renderToggle("remember_last_tab", "Lembrar última aba aberta")}
            </div>

            {/* Abas principais */}
            <div className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.06] flex flex-col gap-1.5">
              <div className="text-[10px] uppercase tracking-wider text-sky-300/80 font-semibold mb-0.5">
                Abas visíveis na ilha
              </div>
              {renderToggle("enable_media", "Mídia")}
              {renderToggle("enable_agenda", "Agenda (Clima, Calendário e Reuniões)")}
              {renderToggle("enable_productivity", "Foco (Pomodoro, Tarefas, Notas, Avisos)")}
              {renderToggle("enable_wellness", "Saúde (Hidratação, Olhos, Alongamento)")}
              {renderToggle("enable_desktop", "Desktop (Modo Clean, Alfabética e Pastas)")}
              {renderToggle("enable_tools", "Ferramentas (Clipboard e Ditado por Voz)")}
              {renderToggle("enable_system", "Sistema (CPU, RAM, Bateria, Discos)")}
              {renderToggle("enable_agents", "Agentes de IA locais")}
            </div>

            {/* Sub-recursos por módulo (acordeão compacto) */}
            <div className="rounded-2xl bg-white/[0.04] border border-white/[0.06] divide-y divide-white/[0.06] overflow-hidden">
              {[
                {
                  id: "media",
                  title: "Sub-recursos: Mídia",
                  body: (
                    <div className="flex flex-col gap-1.5">
                      {renderToggle("show_media_volume", "Controle de Volume Master")}
                      {renderToggle("show_media_ambient", "Player de Sons de Foco / Lo-fi")}
                      {renderToggle("show_lyrics", "Exibir bloco de Letras sincronizadas")}
                    </div>
                  ),
                },
                {
                  id: "agenda",
                  title: "Sub-recursos: Agenda",
                  body: (
                    <div className="flex flex-col gap-1.5">
                      {renderToggle("show_agenda_weather", "Card de Clima (estilo iPhone)")}
                      {renderToggle("show_agenda_calendar", "Calendário mensal interativo")}
                      {renderToggle("show_agenda_meetings", "Lista de compromissos / .ics")}
                    </div>
                  ),
                },
                {
                  id: "prod",
                  title: "Sub-recursos: Foco",
                  body: (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-[11px] text-slate-300 pb-1">
                        <span>Sub-aba padrão</span>
                        <select
                          value={settings.default_prod_subtab}
                          onChange={(e) => onUpdateSettings({ default_prod_subtab: e.target.value })}
                          className="bg-slate-900 border border-white/10 rounded-lg px-2 py-0.5 text-[10.5px] text-white"
                        >
                          <option value="pomodoro">Pomodoro</option>
                          <option value="tasks">Tarefas</option>
                          <option value="notes">Notas</option>
                          <option value="reminders">Avisos</option>
                        </select>
                      </div>
                      {renderToggle("show_prod_pomodoro", "Pomodoro")}
                      {renderToggle("show_prod_tasks", "Tarefas")}
                      {renderToggle("show_prod_notes", "Notas rápidas")}
                      {renderToggle("show_prod_reminders", "Lembretes")}
                    </div>
                  ),
                },
                {
                  id: "desktop",
                  title: "Sub-recursos: Desktop",
                  body: (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-[11px] text-slate-300 pb-1">
                        <span>Sub-aba padrão</span>
                        <select
                          value={settings.default_desktop_subtab}
                          onChange={(e) =>
                            onUpdateSettings({ default_desktop_subtab: e.target.value })
                          }
                          className="bg-slate-900 border border-white/10 rounded-lg px-2 py-0.5 text-[10.5px] text-white"
                        >
                          <option value="clean">Modo Clean</option>
                          <option value="sort">Ordenar Ícones</option>
                          <option value="folders">Organizar em Pastas</option>
                        </select>
                      </div>
                      {renderToggle("show_desktop_clean", "Modo Clean (ocultar ícones / arquivar)")}
                      {renderToggle("show_desktop_sort", "Ordenação Alfabética / Nativa (sem pastas)")}
                      {renderToggle("show_desktop_folders", "Organizar em Pastas por categoria")}
                    </div>
                  ),
                },
                {
                  id: "tools",
                  title: "Sub-recursos: Ferramentas",
                  body: (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-[11px] text-slate-300 pb-1">
                        <span>Sub-aba padrão</span>
                        <select
                          value={settings.default_tool_subtab}
                          onChange={(e) => onUpdateSettings({ default_tool_subtab: e.target.value })}
                          className="bg-slate-900 border border-white/10 rounded-lg px-2 py-0.5 text-[10.5px] text-white"
                        >
                          <option value="clipboard">Clipboard</option>
                          <option value="dictation">Voz / Ditado</option>
                        </select>
                      </div>
                      {renderToggle("show_tool_clipboard", "Histórico do Clipboard")}
                      {renderToggle("show_tool_dictation", "Ditado por Voz (pt-BR)")}
                    </div>
                  ),
                },
                {
                  id: "system",
                  title: "Sub-recursos: Sistema & Agentes",
                  body: (
                    <div className="flex flex-col gap-1.5">
                      {renderToggle("show_sys_cpu_ram", "Cards de CPU e RAM")}
                      {renderToggle("show_sys_battery", "Status de Bateria / Energia")}
                      {renderToggle("show_sys_disks", "Uso de Discos")}
                      {renderToggle("show_agents_webhook", "Painel de Webhooks em Agentes")}
                    </div>
                  ),
                },
              ].map((sec) => {
                const isOpen = openSection === sec.id;
                return (
                  <div key={sec.id}>
                    <button
                      type="button"
                      onClick={() => setOpenSection(isOpen ? null : sec.id)}
                      className="w-full px-3 py-2 flex items-center justify-between text-[11px] font-medium text-slate-200 hover:bg-white/[0.03] cursor-pointer"
                    >
                      <span>{sec.title}</span>
                      {isOpen ? (
                        <ChevronDown className="w-3.5 h-3.5 text-sky-300" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </button>
                    {isOpen && <div className="px-3 pb-2.5 pt-1">{sec.body}</div>}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {sub === "pill" && (
          <div className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.06] flex flex-col gap-2">
            <div className="text-[10px] uppercase tracking-wider text-sky-300/80 font-semibold">
              Widgets da pílula recolhida
            </div>
            {renderToggle("show_mascot", "Mostrar mascote Icex")}
            {renderToggle("pill_show_clock", "Relógio (HH:MM)")}
            {renderToggle("pill_show_weather", "Temperatura atual")}
            {renderToggle("pill_show_hydration", "Contador de hidratação (copos)")}
            {renderToggle("pill_show_cpu", "Percentual de CPU")}
            {renderToggle("pill_show_volume_hud", "Mini HUD de volume ao alterar som")}
            {renderToggle("pill_show_media_status", "Música tocando / Lo-fi na pílula")}
            {renderToggle(
              "show_lyrics_in_pill",
              "Mostrar letra na pílula (requer Letras ativo)",
              !settings.show_lyrics
            )}
            {renderToggle("pill_show_agent_status", "Status de Agente IA pensando")}
            {renderToggle("pill_show_meeting_countdown", "Contagem regressiva de reunião")}
          </div>
        )}

        {sub === "island" && (
          <>
            {/* Comportamento */}
            <div className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.06] flex flex-col gap-2">
              <div className="text-[10px] uppercase tracking-wider text-sky-300/80 font-semibold">
                Comportamento & Privacidade
              </div>
              {renderToggle("auto_hide_idle", "Ocultar ilha fora do topo central")}

              {settings.auto_hide_idle && (
                <div className="pl-2 border-l border-sky-400/30 flex flex-col gap-1.5 py-0.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
                    <span>Atraso para sumir ({settings.auto_hide_delay_ms} ms)</span>
                    <input
                      type="range"
                      min={150}
                      max={2000}
                      step={50}
                      value={settings.auto_hide_delay_ms}
                      onChange={(e) =>
                        onUpdateSettings({ auto_hide_delay_ms: Number(e.target.value) })
                      }
                      className="w-28 accent-sky-400 cursor-pointer"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
                    <span>Largura no topo ({settings.top_trigger_width_px}px)</span>
                    <input
                      type="range"
                      min={120}
                      max={500}
                      step={20}
                      value={settings.top_trigger_width_px}
                      onChange={(e) =>
                        onUpdateSettings({ top_trigger_width_px: Number(e.target.value) })
                      }
                      className="w-28 accent-sky-400 cursor-pointer"
                    />
                  </div>
                </div>
              )}

              {renderToggle("hover_to_expand", "Expandir ao passar o mouse")}
              {renderToggle("auto_hide_fullscreen", "Ocultar em aplicativos tela cheia")}
              {renderToggle("clipboard_monitor_enabled", "Monitorar histórico do Clipboard")}
              {renderToggle("sound_enabled", "Sons suaves de notificação")}

              <label className="flex items-center justify-between text-[11.5px] text-slate-200 cursor-pointer pt-1 border-t border-white/10">
                <span>Iniciar com o Windows</span>
                <input
                  type="checkbox"
                  checked={settings.start_with_windows}
                  onChange={(e) => void toggleAutostart(e.target.checked)}
                  className="accent-sky-400 w-3.5 h-3.5 cursor-pointer"
                />
              </label>
            </div>

            {/* Aparência */}
            <div className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.06] flex flex-col gap-2">
              <div className="text-[10px] uppercase tracking-wider text-sky-300/80 font-semibold">
                Aparência, Formato & Tela
              </div>

              <div className="flex items-center justify-between gap-2 text-[11.5px] text-slate-200">
                <span>Estilo reduzido</span>
                <div className="grid grid-cols-2 gap-1">
                  {[
                    { id: "notch" as CollapsedStyle, label: "Entalhe (iPhone)" },
                    { id: "pill" as CollapsedStyle, label: "Pílula" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        const nextOffset =
                          opt.id === "notch" ? 0 : Math.max(4, settings.top_offset);
                        onUpdateSettings({
                          collapsed_style: opt.id,
                          top_offset: nextOffset,
                        });
                        void invoke("reposition_island", {
                          monitorIndex: settings.monitor_index,
                          topOffset: nextOffset,
                        });
                      }}
                      className={`px-2 py-1 rounded-lg text-[10.5px] cursor-pointer transition-colors ${
                        settings.collapsed_style === opt.id
                          ? "bg-sky-400/25 text-sky-100 border border-sky-300/35 font-semibold"
                          : "bg-white/6 text-slate-400 hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1 text-[11.5px] text-slate-200">
                <span>Tamanho da ilha estendida</span>
                <div className="grid grid-cols-4 gap-1">
                  {EXPANDED_SIZES.map((sz) => (
                    <button
                      key={sz.id}
                      type="button"
                      onClick={() => onUpdateSettings({ expanded_size: sz.id })}
                      className={`py-1 px-1 rounded-lg text-center cursor-pointer transition-colors ${
                        settings.expanded_size === sz.id
                          ? "bg-sky-400/25 text-sky-100 border border-sky-300/35 font-semibold"
                          : "bg-white/6 text-slate-400 hover:text-white"
                      }`}
                      title={sz.hint}
                    >
                      <div className="text-[10.5px] leading-tight">{sz.label}</div>
                      <div className="text-[8.5px] opacity-70">{sz.hint}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-[11.5px] text-slate-200 pt-1 border-t border-white/10">
                <span>Opacidade do vidro ({settings.island_opacity}%)</span>
                <input
                  type="range"
                  min={60}
                  max={100}
                  value={settings.island_opacity}
                  onChange={(e) => onUpdateSettings({ island_opacity: Number(e.target.value) })}
                  className="w-32 accent-sky-400 cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between gap-2 text-[11.5px] text-slate-200">
                <span>Borda / Destaque</span>
                <div className="flex items-center gap-1.5">
                  {THEME_SWATCHES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onUpdateSettings({ accent_theme: t.id })}
                      className={`w-5 h-5 rounded-full border-2 cursor-pointer transition-transform ${
                        settings.accent_theme === t.id
                          ? "border-white scale-110"
                          : "border-white/20 opacity-75 hover:opacity-100"
                      }`}
                      style={{ backgroundColor: t.color }}
                      title={t.label}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                <span className="text-[11.5px] text-slate-200">Monitor</span>
                <select
                  value={settings.monitor_index}
                  onChange={(e) => {
                    const idx = Number(e.target.value);
                    onUpdateSettings({ monitor_index: idx });
                    void invoke("reposition_island", {
                      monitorIndex: idx,
                      topOffset: settings.collapsed_style === "notch" ? 0 : settings.top_offset,
                    });
                  }}
                  className="bg-slate-900 border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white max-w-[200px]"
                >
                  {monitors.length === 0 ? (
                    <option value={0}>Monitor Principal</option>
                  ) : (
                    monitors.map((m) => (
                      <option key={m.index} value={m.index}>
                        Monitor {m.index + 1} ({m.width}x{m.height})
                      </option>
                    ))
                  )}
                </select>
              </div>

              {settings.collapsed_style === "notch" ? (
                <div className="text-[10.5px] text-slate-400">
                  No modo Entalhe (iPhone), a ilha fica colada na borda superior (0px).
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11.5px] text-slate-200">
                    Distância do topo ({settings.top_offset}px)
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={24}
                    value={settings.top_offset}
                    onChange={(e) => {
                      const offset = Number(e.target.value);
                      onUpdateSettings({ top_offset: offset });
                      void invoke("reposition_island", {
                        monitorIndex: settings.monitor_index,
                        topOffset: offset,
                      });
                    }}
                    className="w-32 accent-sky-400 cursor-pointer"
                  />
                </div>
              )}
            </div>
          </>
        )}

        {sub === "defaults" && (
          <>
            {/* Atualizações (GitHub Releases) */}
            <div className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.07] flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[10px] uppercase tracking-wider text-sky-300/80 font-semibold">
                  Atualizações (GitHub)
                </div>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/8 text-slate-300 font-mono">
                  v{appVersion}
                </span>
              </div>

              {renderToggle("auto_check_updates", "Verificar atualizações ao iniciar")}

              {updateError && (
                <div className="text-[10.5px] text-rose-200 bg-rose-500/15 border border-rose-400/25 rounded-xl px-2.5 py-1.5">
                  {updateError}
                </div>
              )}

              {updateInfo?.has_update ? (
                <div className="p-2 rounded-xl bg-emerald-500/12 border border-emerald-400/25 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-emerald-200">
                      Nova versão v{updateInfo.latest_version} disponível!
                    </span>
                    {updateInfo.asset_size && (
                      <span className="text-[9.5px] text-emerald-300/80">
                        {(updateInfo.asset_size / 1_048_576).toFixed(2)} MB
                      </span>
                    )}
                  </div>
                  {updateInfo.release_notes && (
                    <div className="text-[10px] text-slate-300 max-h-14 overflow-y-auto icex-scroll whitespace-pre-line leading-snug">
                      {updateInfo.release_notes.trim()}
                    </div>
                  )}
                  {updateInstalling && (
                    <div className="flex flex-col gap-1">
                      <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-emerald-400 transition-all duration-150"
                          style={{ width: `${updateProgress?.percent ?? 0}%` }}
                        />
                      </div>
                      <div className="text-[9.5px] text-emerald-200">
                        {updateProgress?.stage === "installing"
                          ? "Instalando e reiniciando IcexIsland..."
                          : `Baixando instalador... ${updateProgress?.percent ?? 0}%`}
                      </div>
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={updateInstalling || !updateInfo.download_url}
                    onClick={onInstallUpdate}
                    className="w-full py-1.5 px-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-50 text-slate-950 text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ArrowDownToLine className="w-3.5 h-3.5" />
                    <span>
                      {updateInstalling
                        ? "Atualizando..."
                        : `Baixar e Atualizar para v${updateInfo.latest_version}`}
                    </span>
                  </button>
                </div>
              ) : (
                updateInfo && (
                  <div className="text-[10.5px] text-emerald-300/90 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Você já está na versão mais recente (v{appVersion}).</span>
                  </div>
                )
              )}

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={updateChecking || updateInstalling}
                  onClick={onCheckForUpdates}
                  className="py-1.5 px-2 rounded-xl bg-white/8 hover:bg-white/15 disabled:opacity-45 text-[11px] text-slate-100 font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${updateChecking ? "animate-spin text-sky-300" : ""}`} />
                  <span>{updateChecking ? "Verificando..." : "Verificar agora"}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void invoke("open_external_url", {
                      url:
                        updateInfo?.release_url ||
                        "https://github.com/icexsilent/IcexIsland/releases",
                    })
                  }
                  className="py-1.5 px-2 rounded-xl bg-white/6 hover:bg-white/12 text-[11px] text-slate-300 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Releases</span>
                </button>
              </div>
            </div>

            {/* Tempos padrão Pomodoro */}
            <div className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.06] flex flex-col gap-2">
              <div className="text-[10px] uppercase tracking-wider text-sky-300/80 font-semibold">
                Pomodoro padrão (minutos)
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { key: "pomodoro_focus_min" as const, label: "Foco", min: 5, max: 90 },
                  { key: "pomodoro_short_min" as const, label: "Curta", min: 1, max: 30 },
                  { key: "pomodoro_long_min" as const, label: "Longa", min: 5, max: 60 },
                ].map((f) => (
                  <label key={f.key} className="flex flex-col gap-1 text-[10.5px] text-slate-300">
                    <span>{f.label}</span>
                    <input
                      type="number"
                      min={f.min}
                      max={f.max}
                      value={settings[f.key]}
                      onChange={(e) => {
                        const v = Math.max(f.min, Math.min(f.max, Number(e.target.value) || f.min));
                        onUpdateSettings({ [f.key]: v });
                      }}
                      className="bg-slate-900 border border-white/10 rounded-lg px-2 py-1 text-xs text-white"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Padrões de Saúde */}
            <div className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.06] flex flex-col gap-2">
              <div className="text-[10px] uppercase tracking-wider text-sky-300/80 font-semibold">
                Saúde & Bem-estar
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1 text-[10.5px] text-slate-300">
                  <span>Meta de água (copos)</span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={settings.water_goal_cups}
                    onChange={(e) =>
                      onUpdateSettings({
                        water_goal_cups: Math.max(1, Math.min(20, Number(e.target.value) || 8)),
                      })
                    }
                    className="bg-slate-900 border border-white/10 rounded-lg px-2 py-1 text-xs text-white"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[10.5px] text-slate-300">
                  <span>Tamanho do copo (ml)</span>
                  <input
                    type="number"
                    min={50}
                    max={1000}
                    step={50}
                    value={settings.water_cup_ml}
                    onChange={(e) =>
                      onUpdateSettings({
                        water_cup_ml: Math.max(50, Math.min(1000, Number(e.target.value) || 250)),
                      })
                    }
                    className="bg-slate-900 border border-white/10 rounded-lg px-2 py-1 text-xs text-white"
                  />
                </label>
              </div>
            </div>

            {/* Cidade do Clima */}
            <div className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.06] flex flex-col gap-2">
              <div className="text-[11px] text-slate-300 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-sky-300" />
                <span>Cidade do Clima: </span>
                <strong className="text-white">{settings.weather_city}</strong>
              </div>

              <form onSubmit={handleCitySearch} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={cityQuery}
                  onChange={(e) => setCityQuery(e.target.value)}
                  placeholder="Buscar cidade..."
                  className="flex-1 bg-white/[0.06] border border-white/10 rounded-xl px-2.5 py-1 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400/60"
                />
                <button
                  type="submit"
                  disabled={searching}
                  className="px-2.5 py-1 rounded-xl bg-sky-400/85 hover:bg-sky-300 text-slate-950 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Search className="w-3 h-3" />
                  <span>{searching ? "..." : "Buscar"}</span>
                </button>
              </form>

              {cityResults.length > 0 && (
                <div className="flex flex-col gap-1 max-h-24 overflow-y-auto icex-scroll">
                  {cityResults.map((c, idx) => (
                    <button
                      key={`${c.name}-${idx}`}
                      type="button"
                      onClick={() => {
                        const label = [c.name, c.admin1, c.country]
                          .filter(Boolean)
                          .slice(0, 2)
                          .join(", ");
                        onUpdateSettings({
                          weather_city: label,
                          weather_lat: c.latitude,
                          weather_lon: c.longitude,
                        });
                        setCityResults([]);
                        setCityQuery("");
                      }}
                      className="text-left px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-sky-400/20 text-[11px] text-slate-200 cursor-pointer"
                    >
                      {c.name}
                      {c.admin1 ? `, ${c.admin1}` : ""}
                      {c.country ? ` — ${c.country}` : ""}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Restaurar padrão & Sair */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!confirmReset) {
                    setConfirmReset(true);
                    setTimeout(() => setConfirmReset(false), 3000);
                    return;
                  }
                  onResetDefaults();
                  setConfirmReset(false);
                }}
                className="py-2 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-[11px] font-medium text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{confirmReset ? "Confirmar reset?" : "Restaurar padrões"}</span>
              </button>

              <button
                type="button"
                onClick={() => void invoke("quit_app")}
                className="py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/25 text-[11px] font-medium text-rose-200 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Power className="w-3.5 h-3.5" />
                <span>Sair do app</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
