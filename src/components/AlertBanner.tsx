import React from "react";
import {
  Bell,
  CalendarClock,
  Check,
  Clock,
  Droplets,
  ExternalLink,
  Eye,
  PersonStanding,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import {
  MeetingItem,
  PermissionRequest,
  ReminderItem,
  WellnessAlert,
} from "../types";
import { IcexMascot } from "./IcexMascot";

export interface AgentToast {
  agentName: string;
  message: string;
  status: string;
}

interface AlertBannerProps {
  permissionRequest: PermissionRequest | null;
  activeMeeting: MeetingItem | null;
  reminder: ReminderItem | null;
  wellnessAlert: WellnessAlert | null;
  agentToast: AgentToast | null;
  showMascot: boolean;
  onRespondPermission: (id: string, approved: boolean) => void;
  onJoinMeeting: (meeting: MeetingItem) => void;
  onDismissMeeting: (id: string) => void;
  onCompleteReminder: (id: string) => void;
  onSnoozeReminder: (id: string) => void;
  onDrinkWaterFromAlert: () => void;
  onSnoozeWaterAlert: () => void;
  onCompleteEyeBreak: () => void;
  onCompleteStretch: () => void;
  onSnoozeStretch: () => void;
  onDismissAgentToast: () => void;
}

export const AlertBanner: React.FC<AlertBannerProps> = ({
  permissionRequest,
  activeMeeting,
  reminder,
  wellnessAlert,
  agentToast,
  showMascot,
  onRespondPermission,
  onJoinMeeting,
  onDismissMeeting,
  onCompleteReminder,
  onSnoozeReminder,
  onDrinkWaterFromAlert,
  onSnoozeWaterAlert,
  onCompleteEyeBreak,
  onCompleteStretch,
  onSnoozeStretch,
  onDismissAgentToast,
}) => {
  // 1. Pedido de permissão de agente de IA
  if (permissionRequest) {
    return (
      <div className="w-full h-full px-3.5 py-2 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          {showMascot ? (
            <IcexMascot mood="alert" size={28} />
          ) : (
            <div className="w-7 h-7 rounded-full bg-amber-400/20 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-4 h-4 text-amber-300" />
            </div>
          )}
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-wider text-amber-300 font-semibold truncate">
              Permissão • {permissionRequest.agent}
            </div>
            <div className="text-xs font-semibold text-white truncate">
              {permissionRequest.title}
            </div>
            {permissionRequest.detail && (
              <div className="text-[10px] text-slate-300 font-mono truncate">
                {permissionRequest.detail}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onRespondPermission(permissionRequest.id, false)}
            className="px-2.5 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 text-[11px] font-medium text-rose-200 cursor-pointer"
          >
            Recusar
          </button>
          <button
            type="button"
            onClick={() => onRespondPermission(permissionRequest.id, true)}
            className="px-2.5 py-1.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-[11px] font-semibold text-slate-950 flex items-center gap-1 cursor-pointer"
          >
            <Check className="w-3 h-3" />
            <span>Aprovar</span>
          </button>
        </div>
      </div>
    );
  }

  // 2. Reunião começando
  if (activeMeeting) {
    const startLabel = new Date(activeMeeting.start_at).toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    });
    return (
      <div className="w-full h-full px-3.5 py-2 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          {showMascot ? (
            <IcexMascot mood="alert" size={28} />
          ) : (
            <CalendarClock className="w-5 h-5 text-sky-300 shrink-0" />
          )}
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-wider text-sky-300 font-semibold">
              Reunião • {startLabel}
            </div>
            <div className="text-xs font-semibold text-white truncate">{activeMeeting.title}</div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onDismissMeeting(activeMeeting.id)}
            className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/18 text-[11px] text-slate-200 cursor-pointer"
          >
            Dispensar
          </button>
          {activeMeeting.url && (
            <button
              type="button"
              onClick={() => onJoinMeeting(activeMeeting)}
              className="px-2.5 py-1.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-[11px] font-semibold text-slate-950 flex items-center gap-1 cursor-pointer"
            >
              <ExternalLink className="w-3 h-3" />
              <span>Entrar</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // 3. Lembrete agendado
  if (reminder) {
    const timeLabel = new Date(reminder.snoozed_until ?? reminder.trigger_at).toLocaleTimeString(
      "pt-BR",
      { hour: "2-digit", minute: "2-digit" }
    );

    return (
      <div className="w-full h-full px-3.5 py-2 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {showMascot ? (
            <IcexMascot mood="alert" size={28} />
          ) : (
            <div className="w-7 h-7 rounded-full bg-amber-400/20 flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4 text-amber-300" />
            </div>
          )}
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-wider text-amber-300 font-semibold flex items-center gap-1">
              <span>Lembrete</span>
              <span className="text-slate-400">• {timeLabel}</span>
            </div>
            <div className="text-xs font-semibold text-white truncate">{reminder.title}</div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onSnoozeReminder(reminder.id)}
            className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/18 text-[11px] font-medium text-slate-200 flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Clock className="w-3 h-3" />
            <span>+10m</span>
          </button>
          <button
            type="button"
            onClick={() => onCompleteReminder(reminder.id)}
            className="px-2.5 py-1.5 rounded-xl bg-sky-500/85 hover:bg-sky-400 text-[11px] font-semibold text-slate-950 flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Check className="w-3 h-3" />
            <span>Feito</span>
          </button>
        </div>
      </div>
    );
  }

  // 4. Bem-estar (Água / Olhos 20-20-20 / Alongamento)
  if (wellnessAlert) {
    if (wellnessAlert.kind === "water") {
      return (
        <div className="w-full h-full px-3.5 py-2 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {showMascot ? (
              <IcexMascot mood="hydrate" size={28} />
            ) : (
              <Droplets className="w-5 h-5 text-sky-300 shrink-0" />
            )}
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wider text-sky-300 font-semibold">
                Hidratação
              </div>
              <div className="text-xs font-semibold text-white truncate">
                Hora de beber um copo de água
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onSnoozeWaterAlert}
              className="px-2 py-1.5 rounded-xl bg-white/10 hover:bg-white/18 text-[11px] text-slate-200 cursor-pointer"
            >
              +15m
            </button>
            <button
              type="button"
              onClick={onDrinkWaterFromAlert}
              className="px-2.5 py-1.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-[11px] font-semibold text-slate-950 flex items-center gap-1 cursor-pointer"
            >
              <Droplets className="w-3 h-3" />
              <span>Bebi 1 copo</span>
            </button>
          </div>
        </div>
      );
    }

    if (wellnessAlert.kind === "eye") {
      return (
        <div className="w-full h-full px-3.5 py-2 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {showMascot ? (
              <IcexMascot mood="focus" size={28} />
            ) : (
              <Eye className="w-5 h-5 text-emerald-300 shrink-0" />
            )}
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wider text-emerald-300 font-semibold">
                Descanso 20-20-20
              </div>
              <div className="text-xs font-semibold text-white truncate tabular-nums">
                Olhe para longe — {wellnessAlert.remainingSecs}s
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onCompleteEyeBreak}
            className="px-3 py-1.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-[11px] font-semibold text-slate-950 cursor-pointer shrink-0"
          >
            Concluir
          </button>
        </div>
      );
    }

    return (
      <div className="w-full h-full px-3.5 py-2 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          {showMascot ? (
            <IcexMascot mood="alert" size={28} />
          ) : (
            <PersonStanding className="w-5 h-5 text-amber-300 shrink-0" />
          )}
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-wider text-amber-300 font-semibold">
              Alongamento
            </div>
            <div className="text-xs font-medium text-white truncate">{wellnessAlert.tip}</div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onSnoozeStretch}
            className="px-2 py-1.5 rounded-xl bg-white/10 hover:bg-white/18 text-[11px] text-slate-200 cursor-pointer"
          >
            +15m
          </button>
          <button
            type="button"
            onClick={onCompleteStretch}
            className="px-2.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[11px] font-semibold text-slate-950 cursor-pointer"
          >
            Feito
          </button>
        </div>
      </div>
    );
  }

  // 5. Toast de agente
  if (agentToast) {
    return (
      <div className="w-full h-full px-3.5 py-2 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {showMascot ? (
            <IcexMascot mood="ai" size={26} />
          ) : (
            <Sparkles className="w-4 h-4 text-sky-300 shrink-0" />
          )}
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-wider text-sky-300 font-semibold">
              {agentToast.agentName}
            </div>
            <div className="text-xs text-slate-100 truncate">{agentToast.message}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismissAgentToast}
          className="p-1.5 rounded-full hover:bg-white/12 text-slate-400 hover:text-white cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return null;
};
