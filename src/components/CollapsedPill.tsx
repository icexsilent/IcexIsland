import React from "react";
import { CalendarClock, Droplets, Headphones, Mic, Volume2, VolumeX } from "lucide-react";
import {
  AiAgentInfo,
  AmbientMode,
  AppSettings,
  HydrationState,
  MascotMood,
  MediaInfo,
  MeetingItem,
  PomodoroState,
  SystemStats,
  VolumeInfo,
  WeatherData,
} from "../types";
import { IcexMascot } from "./IcexMascot";

interface CollapsedPillProps {
  settings: AppSettings;
  mood: MascotMood;
  media: MediaInfo;
  currentLyricLine: string | null;
  ambientPlaying: boolean;
  ambientMode: AmbientMode;
  volume: VolumeInfo;
  showVolumeHud: boolean;
  dictationListening: boolean;
  upcomingMeeting: MeetingItem | null;
  pomodoro: PomodoroState;
  agents: AiAgentInfo[];
  hydration: HydrationState;
  systemStats: SystemStats | null;
  weather: WeatherData | null;
  clockStr: string;
  onExpand: () => void;
  onHoverEnter: () => void;
}

function formatSecs(secs: number): string {
  const s = Math.max(0, Math.floor(secs));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

const AMBIENT_NAMES: Record<AmbientMode, string> = {
  lofi: "Lo-fi Pad",
  rain: "Chuva Suave",
  brown: "Brown Noise",
  arctic: "Brisa Ártica",
};

export const CollapsedPill: React.FC<CollapsedPillProps> = ({
  settings,
  mood,
  media,
  currentLyricLine,
  ambientPlaying,
  ambientMode,
  volume,
  showVolumeHud,
  dictationListening,
  upcomingMeeting,
  pomodoro,
  agents,
  hydration,
  systemStats,
  weather,
  clockStr,
  onExpand,
  onHoverEnter,
}) => {
  const thinkingAgent = agents.find((a) => a.status === "thinking");
  const showMascot = settings.show_mascot;
  const showLyricsInPill = settings.show_lyrics && settings.show_lyrics_in_pill;
  const mascotSize = settings.collapsed_style === "notch" ? 19 : 22;

  // 1. Volume HUD
  if (showVolumeHud && settings.pill_show_volume_hud) {
    return (
      <button
        type="button"
        onClick={onExpand}
        onMouseEnter={onHoverEnter}
        className="w-full h-full px-3.5 flex items-center gap-2.5 text-left cursor-pointer"
      >
        {volume.muted || volume.level === 0 ? (
          <VolumeX className="w-4 h-4 text-rose-400 shrink-0" />
        ) : (
          <Volume2 className="w-4 h-4 text-sky-300 shrink-0" />
        )}
        <div className="flex-1 h-1.5 rounded-full bg-white/15 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-400 to-cyan-200 transition-all duration-150"
            style={{ width: `${volume.muted ? 0 : volume.level}%` }}
          />
        </div>
        <span className="text-[11px] font-semibold tabular-nums text-sky-100 w-8 text-right">
          {volume.muted ? "Mudo" : `${Math.round(volume.level)}%`}
        </span>
      </button>
    );
  }

  // 2. Ditado por voz ativo
  if (dictationListening) {
    return (
      <button
        type="button"
        onClick={onExpand}
        onMouseEnter={onHoverEnter}
        className="w-full h-full px-3 flex items-center justify-between gap-2 cursor-pointer"
      >
        <div className="flex items-center gap-2">
          <Mic className="w-3.5 h-3.5 text-rose-400 animate-pulse" />
          <span className="text-[11.5px] font-medium text-rose-200">Ouvindo ditado...</span>
        </div>
        <span className="w-2 h-2 rounded-full bg-rose-400 animate-ping" />
      </button>
    );
  }

  // 3. Reunião próxima (<= 10 min)
  if (
    upcomingMeeting &&
    settings.pill_show_meeting_countdown &&
    settings.enable_agenda &&
    settings.show_agenda_meetings
  ) {
    const mins = Math.max(1, Math.ceil((upcomingMeeting.start_at - Date.now()) / 60_000));
    return (
      <button
        type="button"
        onClick={onExpand}
        onMouseEnter={onHoverEnter}
        className="w-full h-full px-3 flex items-center justify-between gap-2 cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          {showMascot ? (
            <IcexMascot mood="alert" size={22} />
          ) : (
            <CalendarClock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          )}
          <span className="text-[11.5px] font-medium text-white truncate">
            {upcomingMeeting.title}
          </span>
        </div>
        <span className="text-[10.5px] font-semibold text-amber-300 shrink-0 tabular-nums">
          em {mins}m
        </span>
      </button>
    );
  }

  // 4. Pomodoro ativo
  if (pomodoro.running && settings.enable_productivity && settings.show_prod_pomodoro) {
    const pct =
      pomodoro.totalSecs > 0
        ? ((pomodoro.totalSecs - pomodoro.remainingSecs) / pomodoro.totalSecs) * 100
        : 0;
    return (
      <button
        type="button"
        onClick={onExpand}
        onMouseEnter={onHoverEnter}
        className="w-full h-full px-3 flex items-center justify-between gap-2.5 cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          {showMascot && <IcexMascot mood="focus" size={mascotSize} />}
          <span className="text-[11px] font-medium text-sky-200 truncate">
            {pomodoro.phase === "focus"
              ? "Foco"
              : pomodoro.phase === "short"
                ? "Pausa curta"
                : "Pausa longa"}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-14 h-1 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full bg-sky-400 transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
            />
          </div>
          <span className="text-xs font-bold tabular-nums text-white">
            {formatSecs(pomodoro.remainingSecs)}
          </span>
        </div>
      </button>
    );
  }

  // 5. Agente de IA pensando
  if (thinkingAgent && settings.pill_show_agent_status && settings.enable_agents) {
    return (
      <button
        type="button"
        onClick={onExpand}
        onMouseEnter={onHoverEnter}
        className="w-full h-full px-3 flex items-center justify-between gap-2 cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          {showMascot && <IcexMascot mood="ai" size={mascotSize} />}
          <span className="text-[11.5px] font-medium text-sky-100 truncate">
            {thinkingAgent.name} pensando...
          </span>
        </div>
        <span className="relative flex h-2 w-2 shrink-0">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-sky-300" />
        </span>
      </button>
    );
  }

  // 6. Mídia tocando
  if (
    media.has_media &&
    media.is_playing &&
    settings.pill_show_media_status &&
    settings.enable_media
  ) {
    const label =
      showLyricsInPill && currentLyricLine
        ? currentLyricLine
        : media.artist
          ? `${media.title} — ${media.artist}`
          : media.title;

    return (
      <button
        type="button"
        onClick={onExpand}
        onMouseEnter={onHoverEnter}
        className="w-full h-full px-2.5 flex items-center justify-between gap-2.5 cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {media.thumbnail_base64 ? (
            <img
              src={media.thumbnail_base64}
              alt=""
              className="w-6 h-6 rounded-full object-cover border border-white/20 shrink-0"
            />
          ) : (
            showMascot && <IcexMascot mood="music" size={mascotSize} />
          )}
          <span className="text-[11.5px] truncate text-sky-100 font-medium">{label}</span>
        </div>
        <div className="flex items-end gap-[2px] h-3 shrink-0 pr-1">
          <span className="w-[2.5px] h-full rounded-full bg-sky-300 eq-bar-1" />
          <span className="w-[2.5px] h-full rounded-full bg-cyan-200 eq-bar-2" />
          <span className="w-[2.5px] h-full rounded-full bg-sky-400 eq-bar-3" />
        </div>
      </button>
    );
  }

  // 7. Som ambiente / Lo-fi ativo
  if (
    ambientPlaying &&
    settings.pill_show_media_status &&
    settings.enable_media &&
    settings.show_media_ambient
  ) {
    return (
      <button
        type="button"
        onClick={onExpand}
        onMouseEnter={onHoverEnter}
        className="w-full h-full px-3 flex items-center justify-between gap-2 cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          {showMascot ? (
            <IcexMascot mood="music" size={mascotSize} />
          ) : (
            <Headphones className="w-3.5 h-3.5 text-sky-300 shrink-0" />
          )}
          <span className="text-[11.5px] font-medium text-sky-100 truncate">
            {AMBIENT_NAMES[ambientMode]}
          </span>
        </div>
        <div className="flex items-end gap-[2px] h-3 shrink-0 pr-1">
          <span className="w-[2.5px] h-full rounded-full bg-sky-300 eq-bar-1" />
          <span className="w-[2.5px] h-full rounded-full bg-cyan-200 eq-bar-2" />
          <span className="w-[2.5px] h-full rounded-full bg-sky-400 eq-bar-3" />
        </div>
      </button>
    );
  }

  // 8. Estado ocioso modular
  const showWeather =
    settings.pill_show_weather &&
    settings.enable_agenda &&
    settings.show_agenda_weather &&
    weather !== null;
  const showHydration = settings.pill_show_hydration && settings.enable_wellness;
  const showCpu = settings.pill_show_cpu && settings.show_sys_cpu_ram && systemStats !== null;
  const hasRightWidgets = showWeather || showHydration || showCpu;

  return (
    <button
      type="button"
      onClick={onExpand}
      onMouseEnter={onHoverEnter}
      className="w-full h-full px-3 flex items-center justify-between gap-2 cursor-pointer"
    >
      <div className="flex items-center gap-2">
        {showMascot ? (
          <IcexMascot mood={mood} size={mascotSize} />
        ) : (
          <span className="w-2 h-2 rounded-full bg-sky-400/80" />
        )}
        {settings.pill_show_clock ? (
          <span className="text-xs font-semibold tabular-nums text-slate-100">{clockStr}</span>
        ) : (
          !hasRightWidgets && (
            <span className="text-[11px] font-semibold text-sky-200">IcexIsland</span>
          )
        )}
      </div>

      {hasRightWidgets && (
        <div className="flex items-center gap-1.5 text-[10.5px] text-slate-300/90 tabular-nums">
          {showWeather && <span>{Math.round(weather!.temperature)}°</span>}
          {showHydration && (
            <span
              className="px-1.5 py-0.5 rounded-full bg-sky-400/12 text-sky-200 flex items-center gap-0.5 text-[10px]"
              title="Hidratação de hoje"
            >
              <Droplets className="w-2.5 h-2.5 text-sky-300" />
              <span>
                {hydration.cups}/{settings.water_goal_cups}
              </span>
            </span>
          )}
          {showCpu && (
            <span className="px-1.5 py-0.5 rounded-full bg-white/8 text-[10px] text-slate-200">
              {Math.round(systemStats!.cpu_percent)}%
            </span>
          )}
        </div>
      )}
    </button>
  );
};
