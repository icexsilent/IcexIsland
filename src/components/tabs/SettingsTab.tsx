import React, { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { MapPin, Power, Search } from "lucide-react";
import { AppSettings, CitySearchResult, MonitorInfo } from "../../types";

interface SettingsTabProps {
  settings: AppSettings;
  monitors: MonitorInfo[];
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  settings,
  monitors,
  onUpdateSettings,
}) => {
  const [cityQuery, setCityQuery] = useState("");
  const [cityResults, setCityResults] = useState<CitySearchResult[]>([]);
  const [searching, setSearching] = useState(false);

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

  const toggleItems: { key: keyof AppSettings; label: string }[] = [
    { key: "show_mascot", label: "Mostrar mascote Icex" },
    { key: "auto_hide_idle", label: "Ocultar ilha fora do topo central" },
    { key: "show_lyrics", label: "Mostrar letras na aba de Mídia" },
    { key: "show_lyrics_in_pill", label: "Mostrar letra da música na pílula" },
    { key: "hover_to_expand", label: "Expandir ao passar o mouse" },
    { key: "auto_hide_fullscreen", label: "Ocultar em aplicativos tela cheia" },
    { key: "clipboard_monitor_enabled", label: "Monitorar histórico do Clipboard" },
    { key: "sound_enabled", label: "Sons suaves de notificação" },
  ];

  return (
    <div className="flex flex-col gap-2.5 h-full overflow-y-auto icex-scroll pr-1">
      {/* Toggles */}
      <div className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.06] flex flex-col gap-2">
        {toggleItems.map((item) => {
          const val = Boolean(settings[item.key]);
          return (
            <label
              key={item.key}
              className="flex items-center justify-between text-xs text-slate-200 cursor-pointer"
            >
              <span>{item.label}</span>
              <input
                type="checkbox"
                checked={val}
                onChange={(e) => onUpdateSettings({ [item.key]: e.target.checked })}
                className="accent-sky-400 w-3.5 h-3.5 cursor-pointer"
              />
            </label>
          );
        })}

        <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer pt-1 border-t border-white/10">
          <span>Iniciar com o Windows</span>
          <input
            type="checkbox"
            checked={settings.start_with_windows}
            onChange={(e) => void toggleAutostart(e.target.checked)}
            className="accent-sky-400 w-3.5 h-3.5 cursor-pointer"
          />
        </label>
      </div>

      {/* Monitor e posição */}
      <div className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.06] flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-slate-200">Monitor</span>
          <select
            value={settings.monitor_index}
            onChange={(e) => {
              const idx = Number(e.target.value);
              onUpdateSettings({ monitor_index: idx });
              void invoke("reposition_island", {
                monitorIndex: idx,
                topOffset: settings.top_offset,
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

        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-slate-200">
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
                  const label = [c.name, c.admin1, c.country].filter(Boolean).slice(0, 2).join(", ");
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

      {/* Sair */}
      <button
        type="button"
        onClick={() => void invoke("quit_app")}
        className="w-full py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/25 text-xs font-medium text-rose-200 flex items-center justify-center gap-1.5 cursor-pointer"
      >
        <Power className="w-3.5 h-3.5" />
        <span>Sair do IcexIsland</span>
      </button>
    </div>
  );
};
