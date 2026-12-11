import React from "react";
import { Battery, BatteryCharging, Cpu, HardDrive, MemoryStick, Plug } from "lucide-react";
import { AppSettings, SystemStats } from "../../types";

interface SystemTabProps {
  settings: AppSettings;
  stats: SystemStats | null;
}

export const SystemTab: React.FC<SystemTabProps> = ({ settings, stats }) => {
  const anyVisible =
    settings.show_sys_cpu_ram || settings.show_sys_battery || settings.show_sys_disks;

  return (
    <div className="flex flex-col gap-2.5 h-full overflow-y-auto icex-scroll pr-0.5">
      {!anyVisible && (
        <div className="flex-1 rounded-2xl bg-white/[0.03] border border-white/[0.06] p-6 flex items-center justify-center text-center text-xs text-slate-400">
          Todos os cards de Sistema estão ocultos. Reative em Configurações &gt; Módulos.
        </div>
      )}

      {/* CPU + RAM */}
      {settings.show_sys_cpu_ram && (
        <div className="grid grid-cols-2 gap-2">
          <div className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.07]">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] text-slate-300 flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-sky-300" />
                CPU
              </span>
              <span className="text-xs font-bold tabular-nums text-white">
                {stats ? `${Math.round(stats.cpu_percent)}%` : "--"}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-sky-400 to-cyan-200 transition-all duration-500"
                style={{ width: `${stats ? Math.min(100, stats.cpu_percent) : 0}%` }}
              />
            </div>
          </div>

          <div className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.07]">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] text-slate-300 flex items-center gap-1.5">
                <MemoryStick className="w-3.5 h-3.5 text-sky-300" />
                RAM
              </span>
              <span className="text-xs font-bold tabular-nums text-white">
                {stats ? `${Math.round(stats.ram_percent)}%` : "--"}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-cyan-400 to-indigo-400 transition-all duration-500"
                style={{ width: `${stats ? Math.min(100, stats.ram_percent) : 0}%` }}
              />
            </div>
            {stats && (
              <div className="text-[10px] text-slate-400 mt-1 tabular-nums">
                {stats.ram_used_gb.toFixed(1)} / {stats.ram_total_gb.toFixed(1)} GB
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bateria */}
      {settings.show_sys_battery && (
        <div className="px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.06] flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-200">
            {stats?.battery.has_battery ? (
              stats.battery.is_charging ? (
                <BatteryCharging className="w-4 h-4 text-emerald-400" />
              ) : (
                <Battery className="w-4 h-4 text-sky-300" />
              )
            ) : (
              <Plug className="w-4 h-4 text-sky-300" />
            )}
            <span>
              {stats?.battery.has_battery
                ? stats.battery.is_charging
                  ? "Bateria carregando"
                  : stats.battery.ac_plugged
                    ? "Conectado na tomada"
                    : "Em bateria"
                : "Conectado na tomada / Desktop"}
            </span>
          </div>
          <span className="text-xs font-semibold tabular-nums text-sky-200">
            {stats?.battery.has_battery ? `${stats.battery.percent}%` : "AC"}
          </span>
        </div>
      )}

      {/* Discos */}
      {settings.show_sys_disks && (
        <div className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.06] flex flex-col gap-2">
          <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1.5">
            <HardDrive className="w-3.5 h-3.5 text-sky-300" />
            <span>Armazenamento</span>
          </div>
          {stats && stats.disks.length > 0 ? (
            stats.disks.slice(0, 3).map((d) => (
              <div key={d.mount} className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-200 font-medium truncate">
                    {d.mount} {d.name ? `(${d.name})` : ""}
                  </span>
                  <span className="text-slate-400 tabular-nums">
                    {d.used_gb.toFixed(0)} / {d.total_gb.toFixed(0)} GB ({Math.round(d.percent)}%)
                  </span>
                </div>
                <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-sky-400/80"
                    style={{ width: `${Math.min(100, d.percent)}%` }}
                  />
                </div>
              </div>
            ))
          ) : (
            <div className="text-xs text-slate-500">Carregando discos...</div>
          )}
        </div>
      )}
    </div>
  );
};
