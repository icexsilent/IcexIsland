import React, { useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudLightning,
  CloudRain,
  CloudSnow,
  Droplets,
  ExternalLink,
  Moon,
  Plus,
  RefreshCw,
  Sun,
  Trash2,
  Upload,
  Wind,
  X,
} from "lucide-react";
import { AppSettings, MeetingItem, WeatherData } from "../../types";

interface AgendaTabProps {
  settings: AppSettings;
  weather: WeatherData | null;
  weatherLoading: boolean;
  onRefreshWeather: () => void;
  meetings: MeetingItem[];
  onChangeMeetings: (next: MeetingItem[]) => void;
}

const MONTH_SHORT = [
  "JAN",
  "FEV",
  "MAR",
  "ABR",
  "MAI",
  "JUN",
  "JUL",
  "AGO",
  "SET",
  "OUT",
  "NOV",
  "DEZ",
];

const WEEK_LABELS = ["D", "S", "T", "Q", "Q", "S", "S"];

function dateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function parseIcsDate(raw: string): number | null {
  const cleaned = raw.trim().replace(/^.*:/, "");
  const m = cleaned.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)/);
  if (!m) return null;
  const [, y, mo, d, hh, mm, ss, z] = m;
  if (z === "Z") {
    return Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(hh), Number(mm), Number(ss));
  }
  return new Date(Number(y), Number(mo) - 1, Number(d), Number(hh), Number(mm), Number(ss)).getTime();
}

function parseIcsEvents(icsText: string): MeetingItem[] {
  const unfolded = icsText.replace(/\r?\n[ \t]/g, "");
  const blocks = unfolded.split("BEGIN:VEVENT").slice(1);
  const now = Date.now();
  const parsed: MeetingItem[] = [];

  for (const block of blocks) {
    const body = block.split("END:VEVENT")[0] ?? "";
    const lines = body.split(/\r?\n/);
    let summary = "Reunião importada";
    let startAt: number | null = null;
    let url: string | null = null;

    for (const line of lines) {
      if (line.startsWith("SUMMARY")) {
        const idx = line.indexOf(":");
        if (idx >= 0) summary = line.slice(idx + 1).trim() || summary;
      } else if (line.startsWith("DTSTART")) {
        startAt = parseIcsDate(line);
      } else if (
        line.startsWith("URL") ||
        line.startsWith("LOCATION") ||
        line.startsWith("DESCRIPTION")
      ) {
        const match = line.match(/https?:\/\/[^\s\\,;]+/i);
        if (match && !url) {
          url = match[0];
        }
      }
    }

    if (startAt && startAt > now - 3600_000) {
      parsed.push({
        id: crypto.randomUUID(),
        title: summary,
        start_at: startAt,
        duration_min: 30,
        url,
        dismissed: false,
      });
    }
  }
  return parsed;
}

function renderWeatherIcon(weather: WeatherData | null) {
  if (!weather) return <Sun className="w-6 h-6 text-amber-300" />;
  const code = weather.weather_code;
  if (code >= 95) return <CloudLightning className="w-6 h-6 text-amber-300" />;
  if (code >= 71 && code <= 86) return <CloudSnow className="w-6 h-6 text-sky-200" />;
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return <CloudRain className="w-6 h-6 text-sky-300" />;
  }
  if (code >= 2) return <Cloud className="w-6 h-6 text-slate-200" />;
  return weather.is_day ? (
    <Sun className="w-6 h-6 text-amber-300" />
  ) : (
    <Moon className="w-6 h-6 text-indigo-200" />
  );
}

export const AgendaTab: React.FC<AgendaTabProps> = ({
  settings,
  weather,
  weatherLoading,
  onRefreshWeather,
  meetings,
  onChangeMeetings,
}) => {
  const today = new Date();
  const todayStr = dateKey(today);

  const [viewDate, setViewDate] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date(today.getFullYear(), today.getMonth(), today.getDate()));
  const [showAddForm, setShowAddForm] = useState(false);
  const [meetTitle, setMeetTitle] = useState("");
  const [meetTime, setMeetTime] = useState(() => {
    const d = new Date(Date.now() + 20 * 60_000);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  });
  const [meetUrl, setMeetUrl] = useState("");
  const icsInputRef = useRef<HTMLInputElement | null>(null);

  const showWeather = settings.show_agenda_weather;
  const showCalendar = settings.show_agenda_calendar;
  const showMeetings = settings.show_agenda_meetings;

  const anyVisible = showWeather || showCalendar || showMeetings;

  const meetingDayKeys = useMemo(() => {
    const set = new Set<string>();
    for (const m of meetings) {
      set.add(dateKey(new Date(m.start_at)));
    }
    return set;
  }, [meetings]);

  const calendarCells = useMemo(() => {
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (number | null)[] = [];
    for (let i = 0; i < firstWeekday; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [viewDate]);

  const selectedKey = dateKey(selectedDate);
  const isTodaySelected = selectedKey === todayStr;
  const isCurrentMonth =
    viewDate.getFullYear() === today.getFullYear() && viewDate.getMonth() === today.getMonth();

  const visibleMeetings = useMemo(() => {
    const sorted = [...meetings].sort((a, b) => a.start_at - b.start_at);
    if (isTodaySelected) {
      const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
      return sorted.filter(
        (m) => dateKey(new Date(m.start_at)) === todayStr || m.start_at >= startOfToday
      );
    }
    return sorted.filter((m) => dateKey(new Date(m.start_at)) === selectedKey);
  }, [meetings, isTodaySelected, selectedKey, todayStr, today]);

  const handleAddMeeting = (e: React.FormEvent) => {
    e.preventDefault();
    const [hhStr, mmStr] = meetTime.split(":");
    const hh = Number(hhStr);
    const mm = Number(mmStr);
    if (Number.isNaN(hh) || Number.isNaN(mm)) return;

    const target = new Date(
      selectedDate.getFullYear(),
      selectedDate.getMonth(),
      selectedDate.getDate(),
      hh,
      mm,
      0,
      0
    );
    const cleanUrl = meetUrl.trim();

    onChangeMeetings(
      [
        ...meetings,
        {
          id: crypto.randomUUID(),
          title: meetTitle.trim() || "Compromisso",
          start_at: target.getTime(),
          duration_min: 30,
          url: cleanUrl || null,
          dismissed: false,
        },
      ].sort((a, b) => a.start_at - b.start_at)
    );
    setMeetTitle("");
    setMeetUrl("");
    setShowAddForm(false);
  };

  const handleImportIcs = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const txt = await file.text();
    const imported = parseIcsEvents(txt);
    if (imported.length > 0) {
      onChangeMeetings([...meetings, ...imported].sort((a, b) => a.start_at - b.start_at));
    }
    e.target.value = "";
  };

  const selectedLabel = isTodaySelected
    ? `Hoje · ${selectedDate.getDate()} ${MONTH_SHORT[selectedDate.getMonth()]}`
    : `${selectedDate.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "")}, ${selectedDate.getDate()} ${MONTH_SHORT[selectedDate.getMonth()]}`;

  const weatherGradient =
    weather?.is_day === false
      ? "from-indigo-900/35 via-slate-900/45 to-slate-950/55"
      : "from-sky-500/24 via-blue-600/16 to-indigo-950/35";

  return (
    <div className="h-full overflow-y-auto icex-scroll pr-0.5 flex flex-col gap-2">
      {!anyVisible && (
        <div className="flex-1 rounded-2xl bg-white/[0.03] border border-white/[0.06] p-6 flex items-center justify-center text-center text-xs text-slate-400">
          Todos os cards da Agenda estão ocultos. Reative em Configurações &gt; Módulos.
        </div>
      )}

      {/* Linha superior estilo iPhone/Mac Widgets: Clima + Calendário */}
      {(showWeather || showCalendar) && (
        <div className={`grid gap-2 ${showWeather && showCalendar ? "grid-cols-2" : "grid-cols-1"}`}>
          {/* Widget Clima iOS */}
          {showWeather && (
            <div
              className={`rounded-2xl bg-gradient-to-br ${weatherGradient} border border-sky-300/20 p-2.5 flex flex-col justify-between min-h-[138px]`}
            >
              <div className="flex items-start justify-between gap-1">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-white truncate">
                    {settings.weather_city}
                  </div>
                  <div className="text-3xl font-light tracking-tight tabular-nums text-white leading-none mt-1">
                    {weather ? `${Math.round(weather.temperature)}°` : "--"}
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={onRefreshWeather}
                    disabled={weatherLoading}
                    className="p-1 rounded-full bg-white/10 hover:bg-white/18 text-slate-200 cursor-pointer"
                    title="Atualizar clima"
                  >
                    <RefreshCw className={`w-3 h-3 ${weatherLoading ? "animate-spin" : ""}`} />
                  </button>
                  {renderWeatherIcon(weather)}
                </div>
              </div>

              <div className="mt-2">
                <div className="text-[10.5px] font-medium text-sky-100 truncate">
                  {weather ? weather.description : "Atualizando previsão..."}
                </div>
                {weather && (
                  <>
                    <div className="text-[10px] text-slate-200/90 tabular-nums">
                      Máx {Math.round(weather.temp_max)}° · Mín {Math.round(weather.temp_min)}°
                    </div>
                    <div className="flex items-center gap-2.5 mt-1 text-[9.5px] text-slate-300/85 tabular-nums">
                      <span className="flex items-center gap-0.5">
                        <Droplets className="w-2.5 h-2.5 text-sky-300" />
                        {weather.humidity}%
                      </span>
                      <span className="flex items-center gap-0.5">
                        <Wind className="w-2.5 h-2.5 text-sky-300" />
                        {Math.round(weather.wind_speed)} km/h
                      </span>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Widget Calendário Mensal iPhone / Mac */}
          {showCalendar && (
            <div className="rounded-2xl bg-white/[0.045] border border-white/[0.08] p-2.5 flex flex-col justify-between min-h-[138px]">
              <div className="flex items-center justify-between gap-1 mb-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10.5px] font-bold tracking-wider text-rose-400">
                    {MONTH_SHORT[viewDate.getMonth()]} {viewDate.getFullYear()}
                  </span>
                  {!isCurrentMonth && (
                    <button
                      type="button"
                      onClick={() => {
                        setViewDate(new Date(today.getFullYear(), today.getMonth(), 1));
                        setSelectedDate(
                          new Date(today.getFullYear(), today.getMonth(), today.getDate())
                        );
                      }}
                      className="px-1.5 py-0.5 rounded bg-rose-500/20 text-[9px] text-rose-300 font-medium cursor-pointer"
                    >
                      Hoje
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      setViewDate(
                        (d) => new Date(d.getFullYear(), d.getMonth() - 1, 1)
                      )
                    }
                    className="p-0.5 rounded hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
                    title="Mês anterior"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setViewDate(
                        (d) => new Date(d.getFullYear(), d.getMonth() + 1, 1)
                      )
                    }
                    className="p-0.5 rounded hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
                    title="Próximo mês"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Dias da semana */}
              <div className="grid grid-cols-7 gap-y-0.5 text-center">
                {WEEK_LABELS.map((w, idx) => (
                  <div key={`${w}-${idx}`} className="text-[8.5px] font-semibold text-slate-500">
                    {w}
                  </div>
                ))}

                {calendarCells.map((day, idx) => {
                  if (day === null) {
                    return <div key={`empty-${idx}`} className="h-4" />;
                  }
                  const cellDate = new Date(viewDate.getFullYear(), viewDate.getMonth(), day);
                  const key = dateKey(cellDate);
                  const isToday = key === todayStr;
                  const isSel = key === selectedKey;
                  const hasEvent = meetingDayKeys.has(key);

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedDate(cellDate)}
                      className="flex flex-col items-center justify-center h-[19px] cursor-pointer group"
                    >
                      <span
                        className={`w-[16px] h-[16px] rounded-full flex items-center justify-center text-[9.5px] tabular-nums transition-colors ${
                          isToday
                            ? "bg-rose-500 text-white font-bold"
                            : isSel
                              ? "ring-1 ring-sky-300 bg-sky-400/20 text-white font-semibold"
                              : "text-slate-300 group-hover:bg-white/10"
                        }`}
                      >
                        {day}
                      </span>
                      <span
                        className={`w-1 h-1 rounded-full -mt-0.5 ${
                          hasEvent ? "bg-sky-300" : "bg-transparent"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Card Inferior: Compromissos / "A seguir" estilo Apple Calendar */}
      {showMeetings && (
        <div className="flex-1 min-h-[115px] rounded-2xl bg-white/[0.04] border border-white/[0.07] p-2.5 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[10.5px] uppercase tracking-wider font-bold text-sky-300 truncate">
                {selectedLabel}
              </span>
              <span className="text-[9.5px] px-1.5 py-0.5 rounded-full bg-white/8 text-slate-300 tabular-nums">
                {visibleMeetings.length}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <input
                ref={icsInputRef}
                type="file"
                accept=".ics"
                onChange={(e) => void handleImportIcs(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => icsInputRef.current?.click()}
                className="px-2 py-1 rounded-lg bg-white/8 hover:bg-white/15 text-[10px] text-slate-200 flex items-center gap-1 cursor-pointer"
                title="Importar arquivo .ics"
              >
                <Upload className="w-2.5 h-2.5" />
                <span>.ics</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                className="px-2 py-1 rounded-lg bg-sky-400/90 hover:bg-sky-300 text-slate-950 text-[10px] font-semibold flex items-center gap-0.5 cursor-pointer"
              >
                {showAddForm ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                <span>{showAddForm ? "Fechar" : "Novo"}</span>
              </button>
            </div>
          </div>

          {showAddForm && (
            <form
              onSubmit={handleAddMeeting}
              className="p-2 rounded-xl bg-white/[0.04] border border-white/10 flex flex-col gap-1.5"
            >
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={meetTitle}
                  onChange={(e) => setMeetTitle(e.target.value)}
                  placeholder="Título do compromisso..."
                  className="flex-1 bg-white/[0.06] border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400/60"
                />
                <input
                  type="time"
                  value={meetTime}
                  onChange={(e) => setMeetTime(e.target.value)}
                  className="bg-slate-900 border border-white/10 rounded-lg px-1.5 py-1 text-[11px] text-white focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="url"
                  value={meetUrl}
                  onChange={(e) => setMeetUrl(e.target.value)}
                  placeholder="Link opcional (Meet / Zoom / Teams)"
                  className="flex-1 bg-white/[0.06] border border-white/10 rounded-lg px-2 py-1 text-[10.5px] text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400/60"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 text-[10.5px] font-semibold cursor-pointer"
                >
                  Salvar
                </button>
              </div>
            </form>
          )}

          <div className="flex-1 min-h-0 overflow-y-auto icex-scroll flex flex-col gap-1.5 pr-0.5">
            {visibleMeetings.length === 0 ? (
              <div className="text-[11px] text-slate-500 text-center py-4">
                Sem compromissos para esta data.
              </div>
            ) : (
              visibleMeetings.map((m) => {
                const startDate = new Date(m.start_at);
                const when = startDate.toLocaleTimeString("pt-BR", {
                  hour: "2-digit",
                  minute: "2-digit",
                });
                const diffDay = dateKey(startDate) !== todayStr;
                const dayPrefix = diffDay
                  ? `${startDate.getDate()} ${MONTH_SHORT[startDate.getMonth()]} · `
                  : "";
                const minsLeft = Math.ceil((m.start_at - Date.now()) / 60_000);

                return (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl bg-white/[0.035] border border-white/[0.05]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-1 h-6 rounded-full bg-sky-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[11.5px] font-medium text-white truncate">
                          {m.title}
                        </div>
                        <div className="text-[9.5px] text-slate-400 tabular-nums">
                          {dayPrefix}
                          {when}
                          {minsLeft > 0 && minsLeft <= 90 ? (
                            <span className="text-amber-300 ml-1">• em {minsLeft}m</span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {m.url && (
                        <button
                          type="button"
                          onClick={() => void invoke("open_external_url", { url: m.url })}
                          className="px-2 py-1 rounded-lg bg-sky-400/20 hover:bg-sky-400/35 text-[10px] text-sky-200 flex items-center gap-1 cursor-pointer"
                        >
                          <ExternalLink className="w-2.5 h-2.5" />
                          <span>Entrar</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onChangeMeetings(meetings.filter((item) => item.id !== m.id))
                        }
                        className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                        title="Remover"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
