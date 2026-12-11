import React, { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Bot, Check, ChevronDown, ChevronUp, Copy, RefreshCw, ShieldCheck, X } from "lucide-react";
import { AiAgentInfo, PermissionRequest } from "../../types";

interface AgentsTabProps {
  agents: AiAgentInfo[];
  pendingPermissions: PermissionRequest[];
  showWebhookPanel: boolean;
  onRefresh: () => void;
  onRespondPermission: (id: string, approved: boolean) => void;
}

const STATUS_STYLE: Record<string, { label: string; dot: string; badge: string }> = {
  thinking: {
    label: "Pensando",
    dot: "bg-sky-400 animate-pulse",
    badge: "bg-sky-500/20 text-sky-200 border-sky-400/30",
  },
  idle: {
    label: "Ativo",
    dot: "bg-emerald-400",
    badge: "bg-emerald-500/20 text-emerald-200 border-emerald-400/25",
  },
  done: {
    label: "Concluído",
    dot: "bg-indigo-300",
    badge: "bg-indigo-500/20 text-indigo-200 border-indigo-400/25",
  },
  waiting: {
    label: "Aguardando",
    dot: "bg-amber-400",
    badge: "bg-amber-500/20 text-amber-200 border-amber-400/25",
  },
  error: {
    label: "Erro",
    dot: "bg-rose-400",
    badge: "bg-rose-500/20 text-rose-200 border-rose-400/25",
  },
};

const WEBHOOK_EVENT_CURL = `curl -X POST http://127.0.0.1:47891/event -H "Content-Type: application/json" -d "{\\"agent\\":\\"Claude Code\\",\\"status\\":\\"done\\",\\"message\\":\\"Tarefa finalizada\\"}"`;
const WEBHOOK_PERM_CURL = `curl -X POST http://127.0.0.1:47891/permission -H "Content-Type: application/json" -d "{\\"agent\\":\\"Claude Code\\",\\"title\\":\\"Executar comando\\",\\"detail\\":\\"npm test\\"}"`;

export const AgentsTab: React.FC<AgentsTabProps> = ({
  agents,
  pendingPermissions,
  showWebhookPanel,
  onRefresh,
  onRespondPermission,
}) => {
  const [showWebhook, setShowWebhook] = useState(false);
  const [copiedMode, setCopiedMode] = useState<"event" | "perm" | null>(null);

  const copyCmd = (mode: "event" | "perm") => {
    void navigator.clipboard.writeText(mode === "event" ? WEBHOOK_EVENT_CURL : WEBHOOK_PERM_CURL);
    setCopiedMode(mode);
    setTimeout(() => setCopiedMode(null), 1600);
  };

  return (
    <div className="flex flex-col gap-2 h-full">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[11px] text-slate-300 flex items-center gap-1.5">
          <Bot className="w-3.5 h-3.5 text-sky-300" />
          <span>Agentes locais ({agents.length})</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void invoke("trigger_test_permission")}
            className="px-2 py-1 rounded-lg bg-amber-500/18 hover:bg-amber-500/28 border border-amber-400/25 text-[10.5px] text-amber-200 flex items-center gap-1 cursor-pointer"
          >
            <ShieldCheck className="w-3 h-3" />
            <span>Testar permissão</span>
          </button>
          <button
            type="button"
            onClick={onRefresh}
            className="px-2 py-1 rounded-lg bg-white/8 hover:bg-white/15 text-[10.5px] text-slate-200 flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Atualizar</span>
          </button>
        </div>
      </div>

      {/* Pedidos de Permissão Pendentes */}
      {pendingPermissions.length > 0 && (
        <div className="flex flex-col gap-1.5">
          {pendingPermissions.map((req) => (
            <div
              key={req.id}
              className="p-2.5 rounded-2xl bg-amber-500/12 border border-amber-400/30 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-wider text-amber-300 font-semibold">
                  Permissão • {req.agent}
                </div>
                <div className="text-xs font-semibold text-white truncate">{req.title}</div>
                {req.detail && (
                  <div className="text-[10.5px] text-slate-300 font-mono truncate">
                    {req.detail}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onRespondPermission(req.id, false)}
                  className="p-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 cursor-pointer"
                  title="Recusar"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onRespondPermission(req.id, true)}
                  className="px-2.5 py-1 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Check className="w-3 h-3" />
                  <span>Aprovar</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto icex-scroll flex flex-col gap-2 pr-0.5">
        {agents.length === 0 ? (
          <div className="rounded-2xl bg-white/[0.03] border border-white/[0.06] p-4 text-center">
            <div className="text-xs font-medium text-slate-300">
              Nenhum agente em execução no momento
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Detectamos automaticamente Claude Code, Codex CLI, Gemini CLI, Antigravity, Aider e
              OpenCode.
            </div>
          </div>
        ) : (
          agents.map((agent) => {
            const st = STATUS_STYLE[agent.status] ?? STATUS_STYLE.idle;
            return (
              <div
                key={agent.id}
                className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.07] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${st.dot}`} />
                    <span className="text-xs font-semibold text-white truncate">
                      {agent.name}
                    </span>
                    <span className="text-[9px] uppercase px-1.5 py-0.5 rounded bg-white/6 text-slate-400">
                      {agent.source}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 truncate mt-0.5 pl-4">
                    {agent.message}
                  </div>
                </div>
                <span
                  className={`text-[10px] font-medium px-2 py-0.5 rounded-full border shrink-0 ${st.badge}`}
                >
                  {st.label}
                </span>
              </div>
            );
          })
        )}
      </div>

      {/* Webhook de integração */}
      {showWebhookPanel && (
        <div className="rounded-2xl bg-white/[0.03] border border-white/[0.07] overflow-hidden">
        <button
          type="button"
          onClick={() => setShowWebhook((v) => !v)}
          className="w-full px-3 py-2 flex items-center justify-between text-[11px] text-slate-200 hover:bg-white/[0.03] cursor-pointer"
        >
          <span>Webhooks locais (127.0.0.1:47891)</span>
          {showWebhook ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
        {showWebhook && (
          <div className="px-3 pb-2.5 flex flex-col gap-1.5">
            <div className="flex items-start gap-1.5 bg-slate-950/80 border border-white/10 rounded-xl p-2">
              <div className="flex-1 min-w-0">
                <div className="text-[9.5px] text-slate-400 mb-0.5">Status / Evento (`POST /event`)</div>
                <code className="text-[9.5px] text-sky-200 break-all font-mono leading-snug">
                  {WEBHOOK_EVENT_CURL}
                </code>
              </div>
              <button
                type="button"
                onClick={() => copyCmd("event")}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 shrink-0 cursor-pointer"
                title="Copiar POST /event"
              >
                {copiedMode === "event" ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <div className="flex items-start gap-1.5 bg-slate-950/80 border border-white/10 rounded-xl p-2">
              <div className="flex-1 min-w-0">
                <div className="text-[9.5px] text-slate-400 mb-0.5">
                  Aprovação interativa (`POST /permission`)
                </div>
                <code className="text-[9.5px] text-amber-200 break-all font-mono leading-snug">
                  {WEBHOOK_PERM_CURL}
                </code>
              </div>
              <button
                type="button"
                onClick={() => copyCmd("perm")}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 shrink-0 cursor-pointer"
                title="Copiar POST /permission"
              >
                {copiedMode === "perm" ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        )}
      </div>
      )}
    </div>
  );
};
