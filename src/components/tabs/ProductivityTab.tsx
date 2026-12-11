import React, { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Bell,
  CalendarClock,
  Check,
  Copy,
  ExternalLink,
  FileText,
  ListTodo,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
  Upload,
} from "lucide-react";
import {
  AppSettings,
  MeetingItem,
  NoteItem,
  PomodoroPhase,
  PomodoroState,
  ReminderItem,
  TaskItem,
} from "../../types";

interface ProductivityTabProps {
  settings: AppSettings;
  pomodoro: PomodoroState;
  onStartPausePomodoro: () => void;
  onResetPomodoro: () => void;
  onSelectPomodoroPhase: (phase: PomodoroPhase, customMinutes?: number) => void;
  tasks: TaskItem[];
  onChangeTasks: (next: TaskItem[]) => void;
  notes: NoteItem[];
  onChangeNotes: (next: NoteItem[]) => void;
  reminders: ReminderItem[];
  onChangeReminders: (next: ReminderItem[]) => void;
  onTestReminder: (reminder: ReminderItem) => void;
  meetings: MeetingItem[];
  onChangeMeetings: (next: MeetingItem[]) => void;
}

type SubTab = "pomodoro" | "tasks" | "notes" | "reminders" | "meetings";

function fmtSecs(s: number): string {
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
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
      } else if (line.startsWith("URL") || line.startsWith("LOCATION") || line.startsWith("DESCRIPTION")) {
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

export const ProductivityTab: React.FC<ProductivityTabProps> = ({
  settings,
  pomodoro,
  onStartPausePomodoro,
  onResetPomodoro,
  onSelectPomodoroPhase,
  tasks,
  onChangeTasks,
  notes,
  onChangeNotes,
  reminders,
  onChangeReminders,
  onTestReminder,
  meetings,
  onChangeMeetings,
}) => {
  const availableSubTabs = useMemo(
    () =>
      [
        { id: "pomodoro" as SubTab, label: "Pomo", icon: Timer, enabled: settings.show_prod_pomodoro },
        { id: "tasks" as SubTab, label: "Tarefas", icon: ListTodo, enabled: settings.show_prod_tasks },
        { id: "notes" as SubTab, label: "Notas", icon: FileText, enabled: settings.show_prod_notes },
        { id: "reminders" as SubTab, label: "Avisos", icon: Bell, enabled: settings.show_prod_reminders },
        { id: "meetings" as SubTab, label: "Agenda", icon: CalendarClock, enabled: settings.show_prod_meetings },
      ].filter((item) => item.enabled),
    [
      settings.show_prod_pomodoro,
      settings.show_prod_tasks,
      settings.show_prod_notes,
      settings.show_prod_reminders,
      settings.show_prod_meetings,
    ]
  );

  const initialSub = useMemo(() => {
    const def = settings.default_prod_subtab as SubTab;
    return availableSubTabs.some((t) => t.id === def)
      ? def
      : (availableSubTabs[0]?.id ?? "pomodoro");
  }, [settings.default_prod_subtab, availableSubTabs]);

  const [sub, setSub] = useState<SubTab>(initialSub);

  useEffect(() => {
    if (availableSubTabs.length > 0 && !availableSubTabs.some((t) => t.id === sub)) {
      setSub(availableSubTabs[0].id);
    }
  }, [availableSubTabs, sub]);
  const [taskInput, setTaskInput] = useState("");
  const [taskPriority, setTaskPriority] = useState<TaskItem["priority"]>("medium");

  const [activeNoteId, setActiveNoteId] = useState<string | null>(notes[0]?.id ?? null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [remTitle, setRemTitle] = useState("");
  const [remTime, setRemTime] = useState(() => {
    const d = new Date(Date.now() + 15 * 60_000);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  });
  const [remRepeat, setRemRepeat] = useState(false);

  const [meetTitle, setMeetTitle] = useState("");
  const [meetTime, setMeetTime] = useState(() => {
    const d = new Date(Date.now() + 20 * 60_000);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  });
  const [meetUrl, setMeetUrl] = useState("");
  const icsInputRef = useRef<HTMLInputElement | null>(null);

  const activeNote = notes.find((n) => n.id === activeNoteId) ?? notes[0] ?? null;

  const addTask = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = taskInput.trim();
    if (!trimmed) return;
    onChangeTasks([
      {
        id: crypto.randomUUID(),
        text: trimmed,
        done: false,
        priority: taskPriority,
        created_at: Date.now(),
      },
      ...tasks,
    ]);
    setTaskInput("");
  };

  const addNote = () => {
    const item: NoteItem = {
      id: crypto.randomUUID(),
      title: `Nota ${notes.length + 1}`,
      content: "",
      pinned: false,
      updated_at: Date.now(),
    };
    onChangeNotes([item, ...notes]);
    setActiveNoteId(item.id);
  };

  const updateNote = (id: string, patch: Partial<NoteItem>) => {
    onChangeNotes(
      notes.map((n) => (n.id === id ? { ...n, ...patch, updated_at: Date.now() } : n))
    );
  };

  const deleteNote = (id: string) => {
    const next = notes.filter((n) => n.id !== id);
    onChangeNotes(next);
    if (activeNoteId === id) {
      setActiveNoteId(next[0]?.id ?? null);
    }
  };

  const addReminderAt = (triggerAt: number, customTitle?: string) => {
    const title = (customTitle ?? remTitle).trim() || "Lembrete rápido";
    onChangeReminders([
      {
        id: crypto.randomUUID(),
        title,
        trigger_at: triggerAt,
        repeat_daily: remRepeat,
        done: false,
        snoozed_until: null,
      },
      ...reminders,
    ]);
    if (!customTitle) setRemTitle("");
  };

  const handleCreateClockReminder = (e: React.FormEvent) => {
    e.preventDefault();
    const [hhStr, mmStr] = remTime.split(":");
    const hh = Number(hhStr);
    const mm = Number(mmStr);
    if (Number.isNaN(hh) || Number.isNaN(mm)) return;
    const target = new Date();
    target.setHours(hh, mm, 0, 0);
    if (target.getTime() <= Date.now()) {
      target.setDate(target.getDate() + 1);
    }
    addReminderAt(target.getTime());
  };

  const handleAddMeeting = (e: React.FormEvent) => {
    e.preventDefault();
    const [hhStr, mmStr] = meetTime.split(":");
    const hh = Number(hhStr);
    const mm = Number(mmStr);
    if (Number.isNaN(hh) || Number.isNaN(mm)) return;
    const target = new Date();
    target.setHours(hh, mm, 0, 0);
    if (target.getTime() <= Date.now() - 60_000) {
      target.setDate(target.getDate() + 1);
    }
    const cleanUrl = meetUrl.trim();
    onChangeMeetings(
      [
        ...meetings,
        {
          id: crypto.randomUUID(),
          title: meetTitle.trim() || "Reunião",
          start_at: target.getTime(),
          duration_min: 30,
          url: cleanUrl || null,
          dismissed: false,
        },
      ].sort((a, b) => a.start_at - b.start_at)
    );
    setMeetTitle("");
    setMeetUrl("");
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

  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const pct =
    pomodoro.totalSecs > 0
      ? (pomodoro.totalSecs - pomodoro.remainingSecs) / pomodoro.totalSecs
      : 0;
  const dashOffset = circumference * (1 - Math.min(1, Math.max(0, pct)));

  return (
    <div className="flex flex-col gap-2.5 h-full">
      {availableSubTabs.length === 0 ? (
        <div className="flex-1 rounded-2xl bg-white/[0.03] border border-white/[0.06] p-6 flex items-center justify-center text-center text-xs text-slate-400">
          Todas as sub-abas de Foco estão ocultas. Reative em Configurações &gt; Módulos.
        </div>
      ) : (
        <>
          {/* Sub-navegação */}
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
                  className={`py-1.5 px-1.5 rounded-lg text-[10.5px] font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                    active
                      ? "bg-sky-400/20 text-sky-200 border border-sky-300/25"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

      {/* Pomodoro */}
      {sub === "pomodoro" && (
        <div className="flex-1 flex flex-col items-center justify-between py-2 rounded-2xl bg-white/[0.03] border border-white/[0.06] px-4">
          <div className="flex items-center gap-1.5">
            {[
              { id: "focus" as PomodoroPhase, label: `Foco (${settings.pomodoro_focus_min}m)` },
              { id: "short" as PomodoroPhase, label: `Curta (${settings.pomodoro_short_min}m)` },
              { id: "long" as PomodoroPhase, label: `Longa (${settings.pomodoro_long_min}m)` },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectPomodoroPhase(p.id)}
                className={`px-2.5 py-1 rounded-full text-[11px] cursor-pointer transition-colors ${
                  pomodoro.phase === p.id
                    ? "bg-sky-400/25 text-sky-200 border border-sky-300/30 font-semibold"
                    : "bg-white/5 text-slate-400 hover:text-white"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="relative w-28 h-28 flex items-center justify-center">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 96 96">
              <circle cx="48" cy="48" r={radius} stroke="rgba(255,255,255,0.1)" strokeWidth="6" fill="none" />
              <circle
                cx="48"
                cy="48"
                r={radius}
                stroke="#38BDF8"
                strokeWidth="6"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-all duration-500"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xl font-bold tabular-nums text-white">
                {fmtSecs(pomodoro.remainingSecs)}
              </span>
              <span className="text-[10px] text-sky-300/80 uppercase tracking-wider">
                {pomodoro.running ? "Em andamento" : "Pausado"}
              </span>
            </div>
          </div>

          <div className="w-full flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {[5, 15, 25, 45].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onSelectPomodoroPhase("focus", m)}
                  className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[10px] text-slate-300 cursor-pointer"
                >
                  {m}m
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onResetPomodoro}
                className="p-2 rounded-xl bg-white/8 hover:bg-white/14 text-slate-300 cursor-pointer"
                title="Resetar"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onStartPausePomodoro}
                className="px-3.5 py-1.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                {pomodoro.running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{pomodoro.running ? "Pausar" : "Iniciar"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tarefas */}
      {sub === "tasks" && (
        <div className="flex-1 min-h-0 flex flex-col gap-2">
          <form onSubmit={addTask} className="flex items-center gap-1.5">
            <input
              type="text"
              value={taskInput}
              onChange={(e) => setTaskInput(e.target.value)}
              placeholder="Nova tarefa..."
              className="flex-1 bg-white/[0.06] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400/60"
            />
            <select
              value={taskPriority}
              onChange={(e) => setTaskPriority(e.target.value as TaskItem["priority"])}
              className="bg-slate-900 border border-white/10 rounded-xl px-2 py-1.5 text-[11px] text-slate-200 focus:outline-none"
            >
              <option value="low">Baixa</option>
              <option value="medium">Média</option>
              <option value="high">Alta</option>
            </select>
            <button
              type="submit"
              className="p-1.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 cursor-pointer"
              title="Adicionar tarefa"
            >
              <Plus className="w-4 h-4" />
            </button>
          </form>

          <div className="flex-1 min-h-0 overflow-y-auto icex-scroll flex flex-col gap-1.5 pr-1">
            {tasks.length === 0 ? (
              <div className="text-xs text-slate-500 text-center py-8">
                Nenhuma tarefa cadastrada.
              </div>
            ) : (
              tasks.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] border border-white/[0.06]"
                >
                  <button
                    type="button"
                    onClick={() =>
                      onChangeTasks(
                        tasks.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x))
                      )
                    }
                    className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <span
                      className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${
                        t.done
                          ? "bg-sky-400 border-sky-400 text-slate-950"
                          : "border-white/25"
                      }`}
                    >
                      {t.done && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>
                    <span
                      className={`text-xs truncate ${
                        t.done ? "line-through text-slate-500" : "text-slate-100"
                      }`}
                    >
                      {t.text}
                    </span>
                  </button>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`text-[9px] px-1.5 py-0.5 rounded-full font-medium ${
                        t.priority === "high"
                          ? "bg-rose-500/20 text-rose-300"
                          : t.priority === "medium"
                            ? "bg-amber-500/20 text-amber-300"
                            : "bg-sky-500/20 text-sky-300"
                      }`}
                    >
                      {t.priority === "high" ? "Alta" : t.priority === "medium" ? "Média" : "Baixa"}
                    </span>
                    <button
                      type="button"
                      onClick={() => onChangeTasks(tasks.filter((x) => x.id !== t.id))}
                      className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
          {tasks.some((t) => t.done) && (
            <button
              type="button"
              onClick={() => onChangeTasks(tasks.filter((t) => !t.done))}
              className="self-end text-[10px] text-slate-400 hover:text-sky-300 cursor-pointer"
            >
              Limpar concluídas
            </button>
          )}
        </div>
      )}

      {/* Notas */}
      {sub === "notes" && (
        <div className="flex-1 min-h-0 grid grid-cols-[128px_1fr] gap-2">
          <div className="flex flex-col gap-1.5 min-h-0">
            <button
              type="button"
              onClick={addNote}
              className="w-full py-1.5 px-2 rounded-xl bg-sky-400/20 hover:bg-sky-400/30 border border-sky-300/25 text-[11px] font-medium text-sky-200 flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nova nota</span>
            </button>
            <div className="flex-1 min-h-0 overflow-y-auto icex-scroll flex flex-col gap-1">
              {notes.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => setActiveNoteId(n.id)}
                  className={`w-full text-left px-2.5 py-2 rounded-xl text-[11px] truncate cursor-pointer ${
                    activeNote?.id === n.id
                      ? "bg-white/12 text-white font-semibold"
                      : "bg-white/[0.03] text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {n.title || "Sem título"}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5 rounded-2xl bg-white/[0.03] border border-white/[0.06] p-2.5 min-h-0">
            {activeNote ? (
              <>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={activeNote.title}
                    onChange={(e) => updateNote(activeNote.id, { title: e.target.value })}
                    className="flex-1 bg-transparent text-xs font-semibold text-white focus:outline-none border-b border-white/10 pb-1"
                    placeholder="Título da nota"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(activeNote.content);
                      setCopiedId(activeNote.id);
                      setTimeout(() => setCopiedId(null), 1500);
                    }}
                    className="p-1 text-slate-400 hover:text-sky-300 cursor-pointer"
                    title="Copiar conteúdo"
                  >
                    {copiedId === activeNote.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteNote(activeNote.id)}
                    className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                    title="Excluir nota"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <textarea
                  value={activeNote.content}
                  onChange={(e) => updateNote(activeNote.id, { content: e.target.value })}
                  placeholder="Escreva uma anotação rápida..."
                  className="flex-1 w-full bg-transparent text-xs text-slate-200 placeholder:text-slate-500 resize-none focus:outline-none icex-scroll leading-relaxed"
                />
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-xs text-slate-500">
                Clique em "Nova nota" para começar.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Lembretes */}
      {sub === "reminders" && (
        <div className="flex-1 min-h-0 flex flex-col gap-2">
          <form onSubmit={handleCreateClockReminder} className="flex items-center gap-1.5">
            <input
              type="text"
              value={remTitle}
              onChange={(e) => setRemTitle(e.target.value)}
              placeholder="Lembrar de..."
              className="flex-1 bg-white/[0.06] border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400/60"
            />
            <input
              type="time"
              value={remTime}
              onChange={(e) => setRemTime(e.target.value)}
              className="bg-slate-900 border border-white/10 rounded-xl px-2 py-1.5 text-xs text-white focus:outline-none"
            />
            <button
              type="submit"
              className="p-1.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 cursor-pointer"
              title="Criar lembrete"
            >
              <Plus className="w-4 h-4" />
            </button>
          </form>

          <div className="flex items-center justify-between text-[10px]">
            <div className="flex items-center gap-1">
              <span className="text-slate-400">Atalhos:</span>
              {[10, 30, 60].map((min) => (
                <button
                  key={min}
                  type="button"
                  onClick={() => addReminderAt(Date.now() + min * 60_000)}
                  className="px-2 py-0.5 rounded-md bg-white/8 hover:bg-white/15 text-sky-200 cursor-pointer"
                >
                  +{min}m
                </button>
              ))}
            </div>
            <label className="flex items-center gap-1 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={remRepeat}
                onChange={(e) => setRemRepeat(e.target.checked)}
                className="accent-sky-400"
              />
              <span>Repetir todo dia</span>
            </label>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto icex-scroll flex flex-col gap-1.5 pr-1">
            {reminders.length === 0 ? (
              <div className="text-xs text-slate-500 text-center py-6">
                Nenhum lembrete agendado.
              </div>
            ) : (
              reminders.map((r) => {
                const when = new Date(r.snoozed_until ?? r.trigger_at).toLocaleTimeString(
                  "pt-BR",
                  { hour: "2-digit", minute: "2-digit" }
                );
                return (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] border border-white/[0.06]"
                  >
                    <div className="min-w-0">
                      <div
                        className={`text-xs font-medium truncate ${
                          r.done ? "line-through text-slate-500" : "text-white"
                        }`}
                      >
                        {r.title}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {when} {r.repeat_daily ? "• Diário" : ""} {r.done ? "• Concluído" : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onTestReminder(r)}
                        className="px-2 py-1 rounded-lg bg-white/8 hover:bg-white/15 text-[10px] text-sky-200 cursor-pointer"
                      >
                        Testar
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeReminders(reminders.filter((item) => item.id !== r.id))
                        }
                        className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Reuniões / Agenda */}
      {sub === "meetings" && (
        <div className="flex-1 min-h-0 flex flex-col gap-2">
          <form onSubmit={handleAddMeeting} className="flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={meetTitle}
                onChange={(e) => setMeetTitle(e.target.value)}
                placeholder="Título da reunião (ex: Daily)"
                className="flex-1 bg-white/[0.06] border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400/60"
              />
              <input
                type="time"
                value={meetTime}
                onChange={(e) => setMeetTime(e.target.value)}
                className="bg-slate-900 border border-white/10 rounded-xl px-2 py-1.5 text-xs text-white focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <input
                type="url"
                value={meetUrl}
                onChange={(e) => setMeetUrl(e.target.value)}
                placeholder="Link opcional (Meet / Zoom / Teams)"
                className="flex-1 bg-white/[0.06] border border-white/10 rounded-xl px-2.5 py-1 text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400/60"
              />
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
                className="px-2 py-1 rounded-xl bg-white/8 hover:bg-white/15 text-[11px] text-slate-200 flex items-center gap-1 cursor-pointer shrink-0"
                title="Importar arquivo .ics do calendário"
              >
                <Upload className="w-3 h-3" />
                <span>.ics</span>
              </button>
              <button
                type="submit"
                className="px-2.5 py-1 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          </form>

          <div className="flex-1 min-h-0 overflow-y-auto icex-scroll flex flex-col gap-1.5 pr-1">
            {meetings.length === 0 ? (
              <div className="text-xs text-slate-500 text-center py-6">
                Nenhuma reunião agendada. Adicione acima ou importe um `.ics`.
              </div>
            ) : (
              meetings.map((m) => {
                const when = new Date(m.start_at).toLocaleTimeString("pt-BR", {
                  hour: "2-digit",
                  minute: "2-digit",
                });
                const minsLeft = Math.ceil((m.start_at - Date.now()) / 60_000);
                return (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] border border-white/[0.06]"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-white truncate">{m.title}</div>
                      <div className="text-[10px] text-slate-400">
                        {when}
                        {minsLeft > 0 && minsLeft <= 60 ? ` • em ${minsLeft}m` : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {m.url && (
                        <button
                          type="button"
                          onClick={() => void invoke("open_external_url", { url: m.url })}
                          className="px-2 py-1 rounded-lg bg-sky-400/20 hover:bg-sky-400/35 text-[10px] text-sky-200 flex items-center gap-1 cursor-pointer"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Entrar</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onChangeMeetings(meetings.filter((item) => item.id !== m.id))
                        }
                        className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};
