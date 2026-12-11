import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  Activity,
  Bot,
  CalendarDays,
  CheckSquare,
  ChevronUp,
  HeartPulse,
  Monitor,
  Music2,
  Settings,
  Wrench,
} from "lucide-react";
import {
  AiAgentInfo,
  AmbientMode,
  AppSettings,
  IslandTab,
  LyricsResult,
  MascotMood,
  MediaInfo,
  MeetingItem,
  MonitorInfo,
  PermissionRequest,
  PersistedData,
  PomodoroPhase,
  PomodoroState,
  ReminderItem,
  SystemStats,
  UpdateInfo,
  UpdateProgress,
  VolumeInfo,
  WeatherData,
  WellnessAlert,
} from "./types";
import { IcexMascot } from "./components/IcexMascot";
import { CollapsedPill } from "./components/CollapsedPill";
import { AgentToast, AlertBanner } from "./components/AlertBanner";
import { MediaTab } from "./components/tabs/MediaTab";
import { AgendaTab } from "./components/tabs/AgendaTab";
import { ProductivityTab } from "./components/tabs/ProductivityTab";
import { WellnessTab } from "./components/tabs/WellnessTab";
import { DesktopTab } from "./components/tabs/DesktopTab";
import { ToolsTab } from "./components/tabs/ToolsTab";
import { SystemTab } from "./components/tabs/SystemTab";
import { AgentsTab } from "./components/tabs/AgentsTab";
import { SettingsTab } from "./components/tabs/SettingsTab";
import {
  playAgentDoneChime,
  playPomodoroBell,
  playReminderChime,
} from "./utils/sound";
import { setAmbientVolume, startAmbient, stopAmbient } from "./utils/ambientAudio";
import { buildNotchPaths } from "./utils/notchPath";

const STRETCH_TIPS = [
  "Gire os ombros para trás 10 vezes e relaxe o pescoço.",
  "Estique os punhos e dedos por 15 segundos.",
  "Levante-se, estique os braços para cima e respire fundo.",
  "Incline a cabeça suavemente para cada lado por 10 segundos.",
];

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const ACCENT_BORDER_MAP: Record<string, string> = {
  ice: "rgba(155, 231, 255, 0.22)",
  emerald: "rgba(52, 211, 153, 0.28)",
  violet: "rgba(167, 139, 250, 0.28)",
  amber: "rgba(251, 191, 36, 0.28)",
  rose: "rgba(251, 113, 133, 0.28)",
};

const EXPANDED_SIZE_MAP: Record<string, { width: number; height: number }> = {
  mini: { width: 360, height: 276 },
  compact: { width: 396, height: 322 },
  medium: { width: 436, height: 376 },
  large: { width: 476, height: 432 },
};

const DEFAULT_SETTINGS: AppSettings = {
  show_mascot: true,
  show_lyrics: false,
  show_lyrics_in_pill: false,
  hover_to_expand: false,
  auto_hide_idle: true,
  auto_hide_fullscreen: true,
  auto_hide_delay_ms: 450,
  top_trigger_width_px: 280,
  island_opacity: 90,
  accent_theme: "ice",
  collapsed_style: "notch",
  expanded_size: "compact",
  default_tab: "media",
  remember_last_tab: true,
  enable_media: true,
  enable_agenda: true,
  enable_productivity: true,
  enable_wellness: true,
  enable_desktop: true,
  enable_tools: true,
  enable_system: true,
  enable_agents: true,
  show_media_volume: true,
  show_media_ambient: false,
  show_agenda_weather: true,
  show_agenda_calendar: true,
  show_agenda_meetings: true,
  default_prod_subtab: "pomodoro",
  show_prod_pomodoro: true,
  show_prod_tasks: true,
  show_prod_notes: true,
  show_prod_reminders: true,
  default_desktop_subtab: "clean",
  show_desktop_clean: true,
  show_desktop_sort: true,
  show_desktop_folders: true,
  default_tool_subtab: "clipboard",
  show_tool_clipboard: true,
  show_tool_dictation: true,
  show_sys_cpu_ram: true,
  show_sys_battery: true,
  show_sys_disks: true,
  show_agents_webhook: true,
  pill_show_clock: true,
  pill_show_weather: true,
  pill_show_hydration: true,
  pill_show_cpu: true,
  pill_show_volume_hud: true,
  pill_show_media_status: true,
  pill_show_agent_status: true,
  pill_show_meeting_countdown: true,
  monitor_index: 0,
  top_offset: 0,
  weather_city: "São Paulo",
  weather_lat: -23.5505,
  weather_lon: -46.6333,
  pomodoro_focus_min: 25,
  pomodoro_short_min: 5,
  pomodoro_long_min: 15,
  sound_enabled: true,
  start_with_windows: false,
  auto_check_updates: true,
  water_goal_cups: 8,
  water_cup_ml: 250,
  water_reminder_enabled: true,
  water_reminder_min: 60,
  eye_care_enabled: true,
  eye_care_interval_min: 20,
  stretch_enabled: true,
  stretch_interval_min: 60,
  clipboard_monitor_enabled: true,
};

const EMPTY_MEDIA: MediaInfo = {
  has_media: false,
  title: "",
  artist: "",
  album: "",
  is_playing: false,
  position_secs: 0,
  duration_secs: 0,
  thumbnail_base64: null,
  app_id: "",
  updated_at_ms: 0,
};

export function App() {
  const islandRef = useRef<HTMLDivElement | null>(null);
  const notchWrapperRef = useRef<HTMLDivElement | null>(null);
  const notchSvgRef = useRef<SVGSVGElement | null>(null);
  const notchFillPathRef = useRef<SVGPathElement | null>(null);
  const notchStrokePathRef = useRef<SVGPathElement | null>(null);

  const [expanded, setExpanded] = useState(false);
  const [isRevealed, setIsRevealed] = useState(false);
  const [activeTab, setActiveTab] = useState<IslandTab>("media");
  const [loaded, setLoaded] = useState(false);

  const [data, setData] = useState<PersistedData>({
    settings: DEFAULT_SETTINGS,
    notes: [],
    tasks: [],
    reminders: [],
    hydration: { date: todayKey(), cups: 0, last_drink_at: null },
    meetings: [],
    clipboard_history: [],
  });

  const [media, setMedia] = useState<MediaInfo>(EMPTY_MEDIA);
  const [interpolatedPos, setInterpolatedPos] = useState(0);
  const [lyrics, setLyrics] = useState<LyricsResult | null>(null);
  const [lyricsLoading, setLyricsLoading] = useState(false);

  const [ambientMode, setAmbientMode] = useState<AmbientMode>("lofi");
  const [ambientPlaying, setAmbientPlaying] = useState(false);
  const [ambientVolume, setAmbientVolState] = useState(0.35);

  const [volume, setVolume] = useState<VolumeInfo>({ level: 50, muted: false });
  const [showVolumeHud, setShowVolumeHud] = useState(false);
  const volumeHudTimer = useRef<number | null>(null);

  const [systemStats, setSystemStats] = useState<SystemStats | null>(null);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [monitors, setMonitors] = useState<MonitorInfo[]>([]);
  const [agents, setAgents] = useState<AiAgentInfo[]>([]);
  const [pendingPermissions, setPendingPermissions] = useState<PermissionRequest[]>([]);

  const [activeReminder, setActiveReminder] = useState<ReminderItem | null>(null);
  const [activeMeeting, setActiveMeeting] = useState<MeetingItem | null>(null);
  const [wellnessAlert, setWellnessAlert] = useState<WellnessAlert | null>(null);
  const [agentToast, setAgentToast] = useState<AgentToast | null>(null);
  const [celebrating, setCelebrating] = useState(false);
  const [dictationListening, setDictationListening] = useState(false);

  const [appVersion, setAppVersion] = useState("0.6.0");
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateInstalling, setUpdateInstalling] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<UpdateProgress | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [openDefaultsSignal, setOpenDefaultsSignal] = useState(0);

  const [clockStr, setClockStr] = useState(() =>
    new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
  );
  const [lastInteractionMs, setLastInteractionMs] = useState(() => Date.now());
  const [isSleeping, setIsSleeping] = useState(false);

  const [nextWaterAt, setNextWaterAt] = useState(() => Date.now() + 60 * 60_000);
  const [nextEyeAt, setNextEyeAt] = useState(() => Date.now() + 20 * 60_000);
  const [nextStretchAt, setNextStretchAt] = useState(() => Date.now() + 60 * 60_000);
  const [eyeCountdownMin, setEyeCountdownMin] = useState(20);

  const [pomodoro, setPomodoro] = useState<PomodoroState>({
    phase: "focus",
    running: false,
    remainingSecs: 25 * 60,
    totalSecs: 25 * 60,
  });

  const triggerCelebrate = useCallback(() => {
    setCelebrating(true);
    window.setTimeout(() => setCelebrating(false), 3200);
  }, []);

  const touchInteraction = useCallback(() => {
    setLastInteractionMs(Date.now());
    setIsSleeping(false);
  }, []);

  const handleCheckForUpdates = useCallback(async (silent = false) => {
    setUpdateChecking(true);
    if (!silent) setUpdateError(null);
    try {
      const info = await invoke<UpdateInfo>("check_for_updates");
      setUpdateInfo(info);
      setUpdateError(null);
    } catch (err) {
      if (!silent) {
        setUpdateError(String(err));
      }
    } finally {
      setUpdateChecking(false);
    }
  }, []);

  const handleInstallUpdate = useCallback(async () => {
    if (!updateInfo?.download_url) {
      setUpdateError("Instalador .exe não encontrado nesta release do GitHub.");
      return;
    }
    setUpdateInstalling(true);
    setUpdateError(null);
    setUpdateProgress({ downloaded: 0, total: 0, percent: 0, stage: "downloading" });
    try {
      await invoke("download_and_install_update", {
        downloadUrl: updateInfo.download_url,
        version: updateInfo.latest_version,
      });
    } catch (err) {
      setUpdateError(String(err));
      setUpdateInstalling(false);
      setUpdateProgress(null);
    }
  }, [updateInfo]);

  // Tecla Escape recolhe a ilha
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape" && expanded) {
        setExpanded(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded]);

  // Carrega estado persistido e dados iniciais
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [saved, autostart, mons, initMedia, initVol, initAgents, initPerms, ver] =
          await Promise.all([
            invoke<PersistedData>("load_app_data"),
            invoke<boolean>("get_autostart").catch(() => false),
            invoke<MonitorInfo[]>("list_monitors").catch(() => []),
            invoke<MediaInfo>("get_media_state").catch(() => EMPTY_MEDIA),
            invoke<VolumeInfo>("get_volume").catch(() => ({ level: 50, muted: false })),
            invoke<AiAgentInfo[]>("get_ai_agents").catch(() => []),
            invoke<PermissionRequest[]>("get_pending_permissions").catch(() => []),
            invoke<string>("get_app_version").catch(() => "0.6.0"),
          ]);
        if (!mounted) return;
        setAppVersion(ver);
        const mergedSettings = {
          ...DEFAULT_SETTINGS,
          ...saved.settings,
          start_with_windows: autostart,
        };
        if (mergedSettings.collapsed_style === "notch") {
          void invoke("reposition_island", {
            monitorIndex: mergedSettings.monitor_index,
            topOffset: 0,
          });
        }
        const today = todayKey();
        const hydration =
          saved.hydration?.date === today
            ? saved.hydration
            : { date: today, cups: 0, last_drink_at: null };

        setData({
          ...saved,
          settings: mergedSettings,
          hydration,
          meetings: saved.meetings ?? [],
          clipboard_history: saved.clipboard_history ?? [],
        });
        setNextWaterAt(Date.now() + mergedSettings.water_reminder_min * 60_000);
        setNextEyeAt(Date.now() + mergedSettings.eye_care_interval_min * 60_000);
        setNextStretchAt(Date.now() + mergedSettings.stretch_interval_min * 60_000);
        const startTab = mergedSettings.default_tab as IslandTab;
        const tabEnabledMap: Record<IslandTab, boolean> = {
          media: mergedSettings.enable_media,
          agenda: mergedSettings.enable_agenda,
          productivity: mergedSettings.enable_productivity,
          wellness: mergedSettings.enable_wellness,
          desktop: mergedSettings.enable_desktop,
          tools: mergedSettings.enable_tools,
          system: mergedSettings.enable_system,
          agents: mergedSettings.enable_agents,
          settings: true,
        };
        if (tabEnabledMap[startTab]) {
          setActiveTab(startTab);
        } else {
          const first = (["media", "agenda", "productivity", "wellness", "desktop", "tools", "system", "agents"] as IslandTab[]).find(
            (t) => tabEnabledMap[t]
          );
          setActiveTab(first ?? "settings");
        }
        setPomodoro({
          phase: "focus",
          running: false,
          remainingSecs: mergedSettings.pomodoro_focus_min * 60,
          totalSecs: mergedSettings.pomodoro_focus_min * 60,
        });
        setMonitors(mons);
        setMedia(initMedia);
        setInterpolatedPos(initMedia.position_secs);
        setVolume(initVol);
        setAgents(initAgents);
        setPendingPermissions(initPerms);
      } finally {
        if (mounted) setLoaded(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Salva estado persistido com debounce
  useEffect(() => {
    if (!loaded) return;
    const t = window.setTimeout(() => {
      void invoke("save_app_data", { data });
    }, 350);
    return () => window.clearTimeout(t);
  }, [data, loaded]);

  // Gerencia áudio ambiente Lo-fi
  useEffect(() => {
    if (ambientPlaying) {
      startAmbient(ambientMode, ambientVolume);
    } else {
      stopAmbient();
    }
    return () => {
      if (!ambientPlaying) stopAmbient();
    };
  }, [ambientPlaying, ambientMode]);

  useEffect(() => {
    setAmbientVolume(ambientVolume);
  }, [ambientVolume]);

  // Busca clima
  const fetchWeatherNow = useCallback(async () => {
    setWeatherLoading(true);
    try {
      const w = await invoke<WeatherData>("get_weather", {
        lat: data.settings.weather_lat,
        lon: data.settings.weather_lon,
      });
      setWeather(w);
    } catch {
      // ignora erro temporário
    } finally {
      setWeatherLoading(false);
    }
  }, [data.settings.weather_lat, data.settings.weather_lon]);

  useEffect(() => {
    if (!loaded) return;
    void fetchWeatherNow();
    const id = window.setInterval(() => void fetchWeatherNow(), 15 * 60_000);
    return () => window.clearInterval(id);
  }, [loaded, fetchWeatherNow]);

  // Estatísticas do sistema
  useEffect(() => {
    const loadStats = () => {
      void invoke<SystemStats>("get_system_stats")
        .then(setSystemStats)
        .catch(() => {});
    };
    loadStats();
    const id = window.setInterval(loadStats, expanded && activeTab === "system" ? 2000 : 5000);
    return () => window.clearInterval(id);
  }, [expanded, activeTab]);

  // Listeners de eventos do backend Rust
  useEffect(() => {
    const unlisteners: Promise<() => void>[] = [];

    unlisteners.push(
      listen<MediaInfo>("media-update", (ev) => {
        setMedia(ev.payload);
        setInterpolatedPos(ev.payload.position_secs);
      })
    );

    unlisteners.push(
      listen<VolumeInfo>("volume-update", (ev) => {
        setVolume({ level: ev.payload.level, muted: ev.payload.muted });
        if (!ev.payload.initial) {
          setShowVolumeHud(true);
          if (volumeHudTimer.current) window.clearTimeout(volumeHudTimer.current);
          volumeHudTimer.current = window.setTimeout(() => setShowVolumeHud(false), 2000);
        }
      })
    );

    unlisteners.push(
      listen<AiAgentInfo[]>("agents-update", (ev) => {
        setAgents(ev.payload);
      })
    );

    unlisteners.push(
      listen<AiAgentInfo>("agent-webhook-event", (ev) => {
        const info = ev.payload;
        if (info.status === "done" || info.status === "waiting" || info.status === "error") {
          setAgentToast({
            agentName: info.name,
            message: info.message,
            status: info.status,
          });
          if (info.status === "done") triggerCelebrate();
          if (data.settings.sound_enabled) {
            playAgentDoneChime();
          }
          window.setTimeout(() => {
            setAgentToast((cur) => (cur?.agentName === info.name ? null : cur));
          }, 6000);
        }
      })
    );

    unlisteners.push(
      listen<PermissionRequest>("agent-permission-request", (ev) => {
        setPendingPermissions((prev) =>
          prev.some((p) => p.id === ev.payload.id) ? prev : [ev.payload, ...prev]
        );
        if (data.settings.sound_enabled) {
          playReminderChime();
        }
      })
    );

    unlisteners.push(
      listen<{ id: string }>("agent-permission-resolved", (ev) => {
        setPendingPermissions((prev) => prev.filter((p) => p.id !== ev.payload.id));
      })
    );

    unlisteners.push(
      listen<string>("clipboard-update", (ev) => {
        if (!data.settings.clipboard_monitor_enabled) return;
        const text = ev.payload;
        if (!text.trim()) return;
        setData((prev) => {
          const existing = prev.clipboard_history.find((c) => c.text === text);
          const filtered = prev.clipboard_history.filter((c) => c.text !== text);
          const item = {
            id: existing?.id ?? crypto.randomUUID(),
            text,
            pinned: existing?.pinned ?? false,
            copied_at: Date.now(),
          };
          const pinned = filtered.filter((c) => c.pinned);
          const unpinned = filtered.filter((c) => !c.pinned);
          const next = [item, ...pinned, ...unpinned].slice(0, 40);
          return { ...prev, clipboard_history: next };
        });
      })
    );

    unlisteners.push(
      listen<boolean>("island-reveal", (ev) => {
        setIsRevealed(ev.payload);
      })
    );

    unlisteners.push(
      listen("island-outside-click", () => {
        setExpanded(false);
      })
    );

    unlisteners.push(
      listen("tray-toggle-expand", () => {
        touchInteraction();
        setExpanded((v) => !v);
      })
    );

    unlisteners.push(
      listen("tray-open-settings", () => {
        touchInteraction();
        setActiveTab("settings");
        setExpanded(true);
      })
    );

    unlisteners.push(
      listen("tray-check-updates", () => {
        touchInteraction();
        setActiveTab("settings");
        setOpenDefaultsSignal((n) => n + 1);
        setExpanded(true);
        void handleCheckForUpdates(false);
      })
    );

    unlisteners.push(
      listen<UpdateProgress>("update-download-progress", (ev) => {
        setUpdateProgress(ev.payload);
      })
    );

    return () => {
      unlisteners.forEach((p) => {
        void p.then((unlisten) => unlisten());
      });
    };
  }, [
    data.settings.sound_enabled,
    data.settings.clipboard_monitor_enabled,
    touchInteraction,
    triggerCelebrate,
    handleCheckForUpdates,
  ]);

  // Verificação automática silenciosa ao iniciar (se habilitada)
  useEffect(() => {
    if (!loaded || !data.settings.auto_check_updates) return;
    const t = window.setTimeout(() => {
      void handleCheckForUpdates(true);
    }, 8000);
    return () => window.clearTimeout(t);
  }, [loaded, data.settings.auto_check_updates, handleCheckForUpdates]);

  // Busca letras automaticamente apenas se o usuário tiver habilitado letras
  useEffect(() => {
    if (
      (!data.settings.show_lyrics && !data.settings.show_lyrics_in_pill) ||
      !media.has_media ||
      !media.title
    ) {
      setLyrics(null);
      return;
    }
    let cancelled = false;
    setLyricsLoading(true);
    invoke<LyricsResult>("fetch_lyrics", {
      artist: media.artist,
      title: media.title,
      album: media.album,
      duration: media.duration_secs,
    })
      .then((res) => {
        if (!cancelled) setLyrics(res);
      })
      .catch(() => {
        if (!cancelled) setLyrics(null);
      })
      .finally(() => {
        if (!cancelled) setLyricsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    data.settings.show_lyrics,
    data.settings.show_lyrics_in_pill,
    media.has_media,
    media.title,
    media.artist,
    media.album,
    media.duration_secs,
  ]);

  // Interpolação de posição da música
  useEffect(() => {
    if (!media.has_media || !media.is_playing) return;
    const id = window.setInterval(() => {
      setInterpolatedPos((prev) => {
        const next = prev + 0.25;
        return media.duration_secs > 0 ? Math.min(next, media.duration_secs) : next;
      });
    }, 250);
    return () => window.clearInterval(id);
  }, [media.has_media, media.is_playing, media.duration_secs]);

  // Tick principal de 1s: relógio, meia-noite hidratação, lembretes, reuniões e bem-estar
  useEffect(() => {
    const id = window.setInterval(() => {
      const nowMs = Date.now();
      const now = new Date(nowMs);
      setClockStr(now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }));

      // Reset diário da hidratação
      const today = todayKey();
      if (data.hydration.date !== today) {
        setData((prev) => ({
          ...prev,
          hydration: { date: today, cups: 0, last_drink_at: null },
        }));
      }

      if (nowMs - lastInteractionMs > 5 * 60_000) {
        setIsSleeping(true);
      }

      // Lembretes vencidos
      const due = data.reminders.find((r) => {
        if (r.done) return false;
        const target = r.snoozed_until ?? r.trigger_at;
        return target <= nowMs;
      });
      if (due && (!activeReminder || activeReminder.id !== due.id)) {
        setActiveReminder(due);
        if (data.settings.sound_enabled) playReminderChime();
      }

      // Reuniões começando (<= 1 min)
      if (data.settings.enable_agenda && data.settings.show_agenda_meetings) {
        const startingMeet = data.meetings.find(
          (m) => !m.dismissed && m.start_at <= nowMs + 60_000 && m.start_at >= nowMs - 5 * 60_000
        );
        if (startingMeet && (!activeMeeting || activeMeeting.id !== startingMeet.id)) {
          setActiveMeeting(startingMeet);
          if (data.settings.sound_enabled) playReminderChime();
        }
      }

      // Contagem do descanso de olhos (20-20-20)
      setEyeCountdownMin(Math.max(1, Math.ceil((nextEyeAt - nowMs) / 60_000)));

      if (wellnessAlert?.kind === "eye") {
        setWellnessAlert((cur) => {
          if (!cur || cur.kind !== "eye") return cur;
          if (cur.remainingSecs <= 1) {
            if (data.settings.sound_enabled) playPomodoroBell();
            setNextEyeAt(nowMs + data.settings.eye_care_interval_min * 60_000);
            triggerCelebrate();
            return null;
          }
          return { kind: "eye", remainingSecs: cur.remainingSecs - 1 };
        });
      } else if (!wellnessAlert && !expanded && data.settings.enable_wellness) {
        if (data.settings.eye_care_enabled && nowMs >= nextEyeAt) {
          setWellnessAlert({ kind: "eye", remainingSecs: 20 });
          if (data.settings.sound_enabled) playReminderChime();
        } else if (data.settings.water_reminder_enabled && nowMs >= nextWaterAt) {
          setWellnessAlert({ kind: "water" });
          if (data.settings.sound_enabled) playReminderChime();
        } else if (data.settings.stretch_enabled && nowMs >= nextStretchAt) {
          const tip = STRETCH_TIPS[Math.floor(Math.random() * STRETCH_TIPS.length)];
          setWellnessAlert({ kind: "stretch", tip });
          if (data.settings.sound_enabled) playReminderChime();
        }
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [
    lastInteractionMs,
    data.hydration.date,
    data.reminders,
    data.meetings,
    data.settings.sound_enabled,
    data.settings.eye_care_enabled,
    data.settings.eye_care_interval_min,
    data.settings.water_reminder_enabled,
    data.settings.stretch_enabled,
    data.settings.enable_wellness,
    data.settings.enable_agenda,
    data.settings.show_agenda_meetings,
    activeReminder,
    activeMeeting,
    wellnessAlert,
    expanded,
    nextEyeAt,
    nextWaterAt,
    nextStretchAt,
    triggerCelebrate,
  ]);

  // Timer do Pomodoro
  useEffect(() => {
    if (!pomodoro.running) return;
    const id = window.setInterval(() => {
      setPomodoro((prev) => {
        if (!prev.running) return prev;
        if (prev.remainingSecs <= 1) {
          if (data.settings.sound_enabled) playPomodoroBell();
          triggerCelebrate();
          return { ...prev, running: false, remainingSecs: 0 };
        }
        return { ...prev, remainingSecs: prev.remainingSecs - 1 };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [pomodoro.running, data.settings.sound_enabled, triggerCelebrate]);

  const activeLyricIndex = useMemo(() => {
    if (!lyrics || lyrics.synced.length === 0) return -1;
    let idx = -1;
    for (let i = 0; i < lyrics.synced.length; i++) {
      if (lyrics.synced[i].time_secs <= interpolatedPos + 0.35) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [lyrics, interpolatedPos]);

  const currentLyricLine =
    activeLyricIndex >= 0 && lyrics?.synced[activeLyricIndex]?.text
      ? lyrics.synced[activeLyricIndex].text
      : null;

  const upcomingMeeting = useMemo(() => {
    const now = Date.now();
    return (
      data.meetings.find(
        (m) => !m.dismissed && m.start_at > now + 60_000 && m.start_at <= now + 10 * 60_000
      ) ?? null
    );
  }, [data.meetings, clockStr]);

  const mascotMood: MascotMood = useMemo(() => {
    if (celebrating) return "celebrate";
    if (pendingPermissions.length > 0 || activeReminder || activeMeeting) return "alert";
    if (wellnessAlert?.kind === "water") return "hydrate";
    if (wellnessAlert) return "alert";
    if (pomodoro.running) return "focus";
    if (agents.some((a) => a.status === "thinking")) return "ai";
    if ((media.has_media && media.is_playing) || ambientPlaying) return "music";
    if (isSleeping && !expanded) return "sleep";
    return "idle";
  }, [
    celebrating,
    pendingPermissions.length,
    activeReminder,
    activeMeeting,
    wellnessAlert,
    pomodoro.running,
    agents,
    media.has_media,
    media.is_playing,
    ambientPlaying,
    isSleeping,
    expanded,
  ]);

  const activePermission = pendingPermissions[0] ?? null;

  const hasBanner =
    !expanded &&
    (activePermission !== null ||
      activeMeeting !== null ||
      activeReminder !== null ||
      wellnessAlert !== null ||
      agentToast !== null);

  const forceVisible = hasBanner || showVolumeHud || dictationListening;
  const isVisible =
    !data.settings.auto_hide_idle || isRevealed || expanded || forceVisible;

  // Hitbox dinâmica enviada para o Rust
  useEffect(() => {
    const el = islandRef.current;
    if (!el) return;

    const sendBounds = () => {
      const rect = el.getBoundingClientRect();
      void invoke("set_island_bounds", {
        x: rect.left,
        y: rect.top,
        width: rect.width,
        height: rect.height,
        expanded,
        forceVisible,
      });
    };

    sendBounds();
    const ro = new ResizeObserver(sendBounds);
    ro.observe(el);
    const t = window.setTimeout(sendBounds, 380);

    return () => {
      ro.disconnect();
      window.clearTimeout(t);
    };
  }, [
    expanded,
    forceVisible,
    activePermission,
    activeMeeting,
    activeReminder,
    wellnessAlert,
    agentToast,
    showVolumeHud,
    dictationListening,
    upcomingMeeting,
    media.has_media,
    media.is_playing,
    ambientPlaying,
    pomodoro.running,
    agents,
  ]);

  const handleRespondPermission = (id: string, approved: boolean) => {
    touchInteraction();
    setPendingPermissions((prev) => prev.filter((p) => p.id !== id));
    void invoke("respond_agent_permission", { id, approved });
  };

  const handleDrinkCup = () => {
    touchInteraction();
    setData((prev) => {
      const nextCups = prev.hydration.cups + 1;
      if (nextCups === prev.settings.water_goal_cups) {
        triggerCelebrate();
      }
      return {
        ...prev,
        hydration: {
          date: todayKey(),
          cups: nextCups,
          last_drink_at: Date.now(),
        },
      };
    });
    setNextWaterAt(Date.now() + data.settings.water_reminder_min * 60_000);
    setWellnessAlert((cur) => (cur?.kind === "water" ? null : cur));
  };

  const handleCompleteReminder = (id: string) => {
    touchInteraction();
    setData((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r) => {
        if (r.id !== id) return r;
        if (r.repeat_daily) {
          return {
            ...r,
            trigger_at: r.trigger_at + 24 * 60 * 60_000,
            snoozed_until: null,
          };
        }
        return { ...r, done: true, snoozed_until: null };
      }),
    }));
    setActiveReminder(null);
  };

  const handleSnoozeReminder = (id: string) => {
    touchInteraction();
    const snoozeTarget = Date.now() + 10 * 60_000;
    setData((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r) =>
        r.id === id ? { ...r, snoozed_until: snoozeTarget } : r
      ),
    }));
    setActiveReminder(null);
  };

  const handleSelectPomodoroPhase = (phase: PomodoroPhase, customMinutes?: number) => {
    const mins =
      customMinutes ??
      (phase === "focus"
        ? data.settings.pomodoro_focus_min
        : phase === "short"
          ? data.settings.pomodoro_short_min
          : data.settings.pomodoro_long_min);
    setPomodoro({
      phase,
      running: false,
      remainingSecs: mins * 60,
      totalSecs: mins * 60,
    });
  };

  const isNotch = data.settings.collapsed_style !== "pill";
  const isSmallExpanded =
    data.settings.expanded_size === "mini" || data.settings.expanded_size === "compact";
  const expandedDims = EXPANDED_SIZE_MAP[data.settings.expanded_size] ?? EXPANDED_SIZE_MAP.compact;

  const shellWidth = expanded
    ? expandedDims.width
    : hasBanner
      ? isNotch
        ? 364
        : 392
      : (media.has_media && media.is_playing) || upcomingMeeting
        ? isNotch
          ? 278
          : 320
        : isNotch
          ? 216
          : 262;

  const shellHeight = expanded ? expandedDims.height : hasBanner ? (isNotch ? 60 : 64) : isNotch ? 32 : 38;
  const shellRadius = isNotch
    ? expanded
      ? "0 0 22px 22px"
      : hasBanner
        ? "0 0 20px 20px"
        : "0 0 16px 16px"
    : expanded
      ? "26px"
      : hasBanner
        ? "22px"
        : "9999px";

  const mainTabs: {
    id: IslandTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = useMemo(
    () =>
      [
        { id: "media" as IslandTab, label: "Mídia", icon: Music2, enabled: data.settings.enable_media },
        { id: "agenda" as IslandTab, label: "Agenda", icon: CalendarDays, enabled: data.settings.enable_agenda },
        { id: "productivity" as IslandTab, label: "Foco", icon: CheckSquare, enabled: data.settings.enable_productivity },
        { id: "wellness" as IslandTab, label: "Saúde", icon: HeartPulse, enabled: data.settings.enable_wellness },
        { id: "desktop" as IslandTab, label: "Desktop", icon: Monitor, enabled: data.settings.enable_desktop },
        { id: "tools" as IslandTab, label: "Ferram.", icon: Wrench, enabled: data.settings.enable_tools },
        { id: "system" as IslandTab, label: "Sistema", icon: Activity, enabled: data.settings.enable_system },
        { id: "agents" as IslandTab, label: "Agentes", icon: Bot, enabled: data.settings.enable_agents },
      ].filter((t) => t.enabled),
    [
      data.settings.enable_media,
      data.settings.enable_agenda,
      data.settings.enable_productivity,
      data.settings.enable_wellness,
      data.settings.enable_desktop,
      data.settings.enable_tools,
      data.settings.enable_system,
      data.settings.enable_agents,
    ]
  );

  // Redireciona se a aba ativa for desativada nas configurações
  useEffect(() => {
    if (activeTab !== "settings" && !mainTabs.some((t) => t.id === activeTab)) {
      setActiveTab(mainTabs[0]?.id ?? "settings");
    }
  }, [activeTab, mainTabs]);

  // Atualiza tempo do Pomodoro parado quando o padrão for editado
  useEffect(() => {
    setPomodoro((prev) => {
      if (prev.running) return prev;
      const mins =
        prev.phase === "focus"
          ? data.settings.pomodoro_focus_min
          : prev.phase === "short"
            ? data.settings.pomodoro_short_min
            : data.settings.pomodoro_long_min;
      const secs = mins * 60;
      if (prev.totalSecs === secs) return prev;
      return { ...prev, remainingSecs: secs, totalSecs: secs };
    });
  }, [
    data.settings.pomodoro_focus_min,
    data.settings.pomodoro_short_min,
    data.settings.pomodoro_long_min,
  ]);

  const openIsland = useCallback(() => {
    touchInteraction();
    if (!data.settings.remember_last_tab) {
      const target = data.settings.default_tab as IslandTab;
      if (target === "settings" || mainTabs.some((t) => t.id === target)) {
        setActiveTab(target);
      } else {
        setActiveTab(mainTabs[0]?.id ?? "settings");
      }
    }
    setExpanded(true);
  }, [touchInteraction, data.settings.remember_last_tab, data.settings.default_tab, mainTabs]);

  const bgAlpha = Math.max(0.6, Math.min(1, data.settings.island_opacity / 100));
  const borderColor = ACCENT_BORDER_MAP[data.settings.accent_theme] ?? ACCENT_BORDER_MAP.ice;
  const notchFill = `rgba(8, 12, 20, ${bgAlpha})`;
  const notchBottomRadius = expanded ? 22 : hasBanner ? 20 : 16;

  // Sincroniza o SVG único do Notch a 60fps durante transições de largura/altura
  useEffect(() => {
    if (!isNotch) return;
    const syncSvg = () => {
      const wrap = notchWrapperRef.current;
      const svg = notchSvgRef.current;
      const fillEl = notchFillPathRef.current;
      const strokeEl = notchStrokePathRef.current;
      if (!wrap || !svg || !fillEl || !strokeEl) return;
      const rect = wrap.getBoundingClientRect();
      const w = Math.max(44, rect.width);
      const h = Math.max(24, rect.height);
      const { fillD, strokeD } = buildNotchPaths(w, h, 12, notchBottomRadius);
      svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
      fillEl.setAttribute("d", fillD);
      strokeEl.setAttribute("d", strokeD);
    };

    syncSvg();
    const wrap = notchWrapperRef.current;
    const ro = wrap ? new ResizeObserver(syncSvg) : null;
    if (wrap && ro) ro.observe(wrap);

    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      syncSvg();
      if (now - start < 420) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      if (ro) ro.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isNotch, shellWidth, shellHeight, expanded, hasBanner, notchBottomRadius]);

  return (
    <div className="w-screen h-screen flex justify-center items-start bg-transparent pointer-events-none">
      {(() => {
        const islandInnerContent = !expanded ? (
          hasBanner ? (
            <AlertBanner
              permissionRequest={activePermission}
              activeMeeting={activeMeeting}
              reminder={activeReminder}
              wellnessAlert={wellnessAlert}
              agentToast={agentToast}
              showMascot={data.settings.show_mascot}
              onRespondPermission={handleRespondPermission}
              onJoinMeeting={(m) => {
                if (m.url) void invoke("open_external_url", { url: m.url });
                setData((prev) => ({
                  ...prev,
                  meetings: prev.meetings.map((x) =>
                    x.id === m.id ? { ...x, dismissed: true } : x
                  ),
                }));
                setActiveMeeting(null);
              }}
              onDismissMeeting={(id) => {
                setData((prev) => ({
                  ...prev,
                  meetings: prev.meetings.map((x) =>
                    x.id === id ? { ...x, dismissed: true } : x
                  ),
                }));
                setActiveMeeting(null);
              }}
              onCompleteReminder={handleCompleteReminder}
              onSnoozeReminder={handleSnoozeReminder}
              onDrinkWaterFromAlert={handleDrinkCup}
              onSnoozeWaterAlert={() => {
                setNextWaterAt(Date.now() + 15 * 60_000);
                setWellnessAlert(null);
              }}
              onCompleteEyeBreak={() => {
                setNextEyeAt(Date.now() + data.settings.eye_care_interval_min * 60_000);
                setWellnessAlert(null);
              }}
              onCompleteStretch={() => {
                setNextStretchAt(Date.now() + data.settings.stretch_interval_min * 60_000);
                setWellnessAlert(null);
              }}
              onSnoozeStretch={() => {
                setNextStretchAt(Date.now() + 15 * 60_000);
                setWellnessAlert(null);
              }}
              onDismissAgentToast={() => setAgentToast(null)}
            />
          ) : (
            <CollapsedPill
              settings={data.settings}
              mood={mascotMood}
              media={media}
              currentLyricLine={currentLyricLine}
              ambientPlaying={ambientPlaying}
              ambientMode={ambientMode}
              volume={volume}
              showVolumeHud={showVolumeHud}
              dictationListening={dictationListening}
              upcomingMeeting={upcomingMeeting}
              pomodoro={pomodoro}
              agents={agents}
              hydration={data.hydration}
              systemStats={systemStats}
              weather={weather}
              clockStr={clockStr}
              onExpand={openIsland}
              onHoverEnter={() => {
                touchInteraction();
                if (data.settings.hover_to_expand) {
                  openIsland();
                }
              }}
            />
          )
        ) : (
          <div className={`w-full h-full flex flex-col ${isSmallExpanded ? "p-2.5 gap-2" : "p-3 gap-2.5"}`}>
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-1.5 shrink-0">
                {data.settings.show_mascot && (
                  <IcexMascot mood={mascotMood} size={isSmallExpanded ? 18 : 20} />
                )}
                {!isSmallExpanded && (
                  <span className="text-[11.5px] font-bold tracking-tight text-white">
                    Icex<span className="text-sky-300">Island</span>
                  </span>
                )}
              </div>
              <div className="flex items-center gap-0.5">
                {mainTabs.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  const hasBadge = tab.id === "agents" && pendingPermissions.length > 0;
                  const showTabLabel = (!isSmallExpanded && mainTabs.length <= 6) || active;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`relative px-1.5 py-1 rounded-full text-[10px] font-medium flex items-center gap-1 cursor-pointer transition-colors ${
                        active
                          ? "bg-sky-400/22 text-sky-200 border border-sky-300/30"
                          : "text-slate-400 hover:text-slate-200 hover:bg-white/5"
                      }`}
                      title={tab.label}
                    >
                      <Icon className="w-3 h-3 shrink-0" />
                      {showTabLabel && <span>{tab.label}</span>}
                      {hasBadge && (
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                      )}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setActiveTab("settings")}
                  className={`relative p-1.5 rounded-full cursor-pointer transition-colors ${
                    activeTab === "settings"
                      ? "bg-sky-400/22 text-sky-200"
                      : "text-slate-400 hover:text-white hover:bg-white/10"
                  }`}
                  title={
                    updateInfo?.has_update
                      ? `Configurações • Nova versão v${updateInfo.latest_version} disponível`
                      : "Configurações"
                  }
                >
                  <Settings className="w-3.5 h-3.5" />
                  {updateInfo?.has_update && (
                    <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setExpanded(false)}
                  className="p-1.5 rounded-full hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
                  title="Recolher (Esc)"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0">
              {activeTab === "media" && (
                <MediaTab
                  media={media}
                  interpolatedPos={interpolatedPos}
                  volume={volume}
                  lyrics={lyrics}
                  lyricsLoading={lyricsLoading}
                  activeLyricIndex={activeLyricIndex}
                  showLyrics={data.settings.show_lyrics}
                  showVolume={data.settings.show_media_volume}
                  showAmbient={data.settings.show_media_ambient}
                  onToggleShowLyrics={() =>
                    setData((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, show_lyrics: !prev.settings.show_lyrics },
                    }))
                  }
                  onToggleShowAmbient={() => {
                    const nextVal = !data.settings.show_media_ambient;
                    if (!nextVal) setAmbientPlaying(false);
                    setData((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, show_media_ambient: nextVal },
                    }));
                  }}
                  onVolumeChange={setVolume}
                  ambientMode={ambientMode}
                  ambientPlaying={ambientPlaying}
                  ambientVolume={ambientVolume}
                  onSelectAmbientMode={(m) => {
                    setAmbientMode(m);
                    if (!ambientPlaying) setAmbientPlaying(true);
                  }}
                  onToggleAmbient={() => setAmbientPlaying((v) => !v)}
                  onChangeAmbientVolume={setAmbientVolState}
                />
              )}

              {activeTab === "agenda" && (
                <AgendaTab
                  settings={data.settings}
                  weather={weather}
                  weatherLoading={weatherLoading}
                  onRefreshWeather={() => void fetchWeatherNow()}
                  meetings={data.meetings}
                  onChangeMeetings={(meetings) => setData((prev) => ({ ...prev, meetings }))}
                />
              )}

              {activeTab === "productivity" && (
                <ProductivityTab
                  settings={data.settings}
                  pomodoro={pomodoro}
                  onStartPausePomodoro={() =>
                    setPomodoro((prev) => ({
                      ...prev,
                      running: !prev.running,
                      remainingSecs:
                        prev.remainingSecs === 0 ? prev.totalSecs : prev.remainingSecs,
                    }))
                  }
                  onResetPomodoro={() => handleSelectPomodoroPhase(pomodoro.phase)}
                  onSelectPomodoroPhase={handleSelectPomodoroPhase}
                  tasks={data.tasks}
                  onChangeTasks={(tasks) => setData((prev) => ({ ...prev, tasks }))}
                  notes={data.notes}
                  onChangeNotes={(notes) => setData((prev) => ({ ...prev, notes }))}
                  reminders={data.reminders}
                  onChangeReminders={(reminders) => setData((prev) => ({ ...prev, reminders }))}
                  onTestReminder={(r) => {
                    setExpanded(false);
                    setActiveReminder(r);
                    if (data.settings.sound_enabled) playReminderChime();
                  }}
                />
              )}

              {activeTab === "wellness" && (
                <WellnessTab
                  settings={data.settings}
                  hydration={data.hydration}
                  eyeCountdownMin={eyeCountdownMin}
                  onUpdateSettings={(patch) =>
                    setData((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, ...patch },
                    }))
                  }
                  onDrinkCup={handleDrinkCup}
                  onRemoveCup={() =>
                    setData((prev) => ({
                      ...prev,
                      hydration: {
                        ...prev.hydration,
                        cups: Math.max(0, prev.hydration.cups - 1),
                      },
                    }))
                  }
                  onTriggerEyeBreak={() => {
                    setExpanded(false);
                    setWellnessAlert({ kind: "eye", remainingSecs: 20 });
                    if (data.settings.sound_enabled) playReminderChime();
                  }}
                  onTriggerStretch={() => {
                    setExpanded(false);
                    const tip = STRETCH_TIPS[Math.floor(Math.random() * STRETCH_TIPS.length)];
                    setWellnessAlert({ kind: "stretch", tip });
                    if (data.settings.sound_enabled) playReminderChime();
                  }}
                />
              )}

              {activeTab === "desktop" && <DesktopTab settings={data.settings} />}

              {activeTab === "tools" && (
                <ToolsTab
                  settings={data.settings}
                  clipboardHistory={data.clipboard_history}
                  onChangeClipboardHistory={(clipboard_history) =>
                    setData((prev) => ({ ...prev, clipboard_history }))
                  }
                  onSaveDictationAsNote={(text) => {
                    setData((prev) => ({
                      ...prev,
                      notes: [
                        {
                          id: crypto.randomUUID(),
                          title: `Ditado ${new Date().toLocaleTimeString("pt-BR", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}`,
                          content: text,
                          pinned: false,
                          updated_at: Date.now(),
                        },
                        ...prev.notes,
                      ],
                    }));
                    setActiveTab("productivity");
                  }}
                  onSaveDictationAsTask={(text) => {
                    setData((prev) => ({
                      ...prev,
                      tasks: [
                        {
                          id: crypto.randomUUID(),
                          text,
                          done: false,
                          priority: "medium",
                          created_at: Date.now(),
                        },
                        ...prev.tasks,
                      ],
                    }));
                    setActiveTab("productivity");
                  }}
                  onDictationListeningChange={setDictationListening}
                />
              )}

              {activeTab === "system" && (
                <SystemTab settings={data.settings} stats={systemStats} />
              )}

              {activeTab === "agents" && (
                <AgentsTab
                  agents={agents}
                  pendingPermissions={pendingPermissions}
                  showWebhookPanel={data.settings.show_agents_webhook}
                  onRefresh={() => {
                    void invoke<AiAgentInfo[]>("get_ai_agents").then(setAgents);
                  }}
                  onRespondPermission={handleRespondPermission}
                />
              )}

              {activeTab === "settings" && (
                <SettingsTab
                  settings={data.settings}
                  monitors={monitors}
                  appVersion={appVersion}
                  updateInfo={updateInfo}
                  updateChecking={updateChecking}
                  updateInstalling={updateInstalling}
                  updateProgress={updateProgress}
                  updateError={updateError}
                  openDefaultsSignal={openDefaultsSignal}
                  onCheckForUpdates={() => void handleCheckForUpdates(false)}
                  onInstallUpdate={() => void handleInstallUpdate()}
                  onUpdateSettings={(patch) =>
                    setData((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, ...patch },
                    }))
                  }
                  onResetDefaults={() => {
                    setData((prev) => ({
                      ...prev,
                      settings: {
                        ...DEFAULT_SETTINGS,
                        start_with_windows: prev.settings.start_with_windows,
                      },
                    }));
                    void invoke("reposition_island", {
                      monitorIndex: DEFAULT_SETTINGS.monitor_index,
                      topOffset: DEFAULT_SETTINGS.top_offset,
                    });
                  }}
                />
              )}
            </div>
          </div>
        );

        return (
          <div
            className="flex items-start"
            style={{
              opacity: isVisible ? 1 : 0,
              transform: isVisible ? "translateY(0) scale(1)" : "translateY(-130%) scale(0.86)",
              transition:
                "opacity 240ms ease, transform 260ms cubic-bezier(0.32, 0.72, 0, 1)",
              pointerEvents: "none",
            }}
          >
            {isNotch ? (
              <div
                ref={notchWrapperRef}
                style={{
                  width: `${shellWidth + 24}px`,
                  height: `${shellHeight}px`,
                  pointerEvents: "none",
                }}
                className="icex-notch-shell relative"
              >
                <svg
                  ref={notchSvgRef}
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  style={{ filter: "drop-shadow(0 10px 24px rgba(0,0,0,0.55))" }}
                >
                  <path ref={notchFillPathRef} fill={notchFill} />
                  <path ref={notchStrokePathRef} fill="none" stroke={borderColor} strokeWidth="1" />
                </svg>
                <div
                  ref={islandRef}
                  onMouseDown={touchInteraction}
                  style={{
                    marginLeft: "12px",
                    marginRight: "12px",
                    width: "calc(100% - 24px)",
                    borderRadius: shellRadius,
                    pointerEvents: isVisible ? "auto" : "none",
                  }}
                  className="relative z-10 h-full overflow-hidden flex flex-col"
                >
                  {islandInnerContent}
                </div>
              </div>
            ) : (
              <div
                ref={islandRef}
                onMouseDown={touchInteraction}
                style={
                  {
                    width: `${shellWidth}px`,
                    height: `${shellHeight}px`,
                    borderRadius: shellRadius,
                    pointerEvents: isVisible ? "auto" : "none",
                    "--icex-bg-alpha": String(bgAlpha),
                    "--icex-border-color": borderColor,
                  } as React.CSSProperties
                }
                className="icex-island-shell overflow-hidden flex flex-col"
              >
                {islandInnerContent}
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}

export default App;
