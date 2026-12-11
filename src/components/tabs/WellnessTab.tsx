import React from "react";
import { Droplets, Eye, Minus, PersonStanding, Plus } from "lucide-react";
import { AppSettings, HydrationState } from "../../types";

interface WellnessTabProps {
  settings: AppSettings;
  hydration: HydrationState;
  eyeCountdownMin: number;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onDrinkCup: () => void;
  onRemoveCup: () => void;
  onTriggerEyeBreak: () => void;
  onTriggerStretch: () => void;
}

export const WellnessTab: React.FC<WellnessTabProps> = ({
  settings,
  hydration,
  eyeCountdownMin,
  onUpdateSettings,
  onDrinkCup,
  onRemoveCup,
  onTriggerEyeBreak,
  onTriggerStretch,
}) => {
  const goal = Math.max(1, settings.water_goal_cups);
  const pct = Math.min(100, Math.round((hydration.cups / goal) * 100));
  const totalMl = hydration.cups * settings.water_cup_ml;
  const goalMl = goal * settings.water_cup_ml;

  return (
    <div className="flex flex-col gap-2.5 h-full overflow-y-auto icex-scroll pr-1">
      {/* Hidratação */}
      <div className="p-3 rounded-2xl bg-gradient-to-br from-sky-500/12 to-cyan-900/15 border border-sky-300/20 flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-sky-400/20 border border-sky-300/30 flex items-center justify-center">
              <Droplets className="w-4 h-4 text-sky-300" />
            </div>
            <div>
              <div className="text-xs font-semibold text-white">Hidratação diária</div>
              <div className="text-[11px] text-slate-300 tabular-nums">
                {hydration.cups} / {goal} copos • {totalMl} / {goalMl} ml ({pct}%)
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onRemoveCup}
              disabled={hydration.cups === 0}
              className="p-1.5 rounded-xl bg-white/8 hover:bg-white/15 disabled:opacity-35 text-slate-200 cursor-pointer"
              title="Remover 1 copo"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onDrinkCup}
              className="px-2.5 py-1.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>1 Copo</span>
            </button>
          </div>
        </div>

        <div className="h-2 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-sky-400 to-cyan-200 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300 pt-0.5">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.water_reminder_enabled}
              onChange={(e) => onUpdateSettings({ water_reminder_enabled: e.target.checked })}
              className="accent-sky-400"
            />
            <span>Lembrar a cada</span>
            <select
              value={settings.water_reminder_min}
              onChange={(e) => onUpdateSettings({ water_reminder_min: Number(e.target.value) })}
              className="bg-slate-900 border border-white/10 rounded-lg px-1.5 py-0.5 text-[10px] text-white"
            >
              <option value={30}>30m</option>
              <option value={45}>45m</option>
              <option value={60}>60m</option>
              <option value={90}>90m</option>
            </select>
          </label>

          <div className="flex items-center gap-1">
            <span>Meta:</span>
            <select
              value={settings.water_goal_cups}
              onChange={(e) => onUpdateSettings({ water_goal_cups: Number(e.target.value) })}
              className="bg-slate-900 border border-white/10 rounded-lg px-1.5 py-0.5 text-[10px] text-white"
            >
              {[6, 8, 10, 12].map((g) => (
                <option key={g} value={g}>
                  {g} copos
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Descanso de Olhos (20-20-20) */}
      <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/[0.07] flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Eye className="w-4 h-4 text-emerald-300 shrink-0" />
            <div>
              <div className="text-xs font-semibold text-white">Descanso de olhos (20-20-20)</div>
              <div className="text-[10.5px] text-slate-400">
                {settings.eye_care_enabled
                  ? `Próxima pausa de 20s em ~${eyeCountdownMin} min`
                  : "Desativado"}
              </div>
            </div>
          </div>

          <input
            type="checkbox"
            checked={settings.eye_care_enabled}
            onChange={(e) => onUpdateSettings({ eye_care_enabled: e.target.checked })}
            className="accent-emerald-400 w-3.5 h-3.5 cursor-pointer"
          />
        </div>

        <div className="flex items-center justify-between text-[11px]">
          <div className="flex items-center gap-1.5 text-slate-300">
            <span>Intervalo:</span>
            <select
              value={settings.eye_care_interval_min}
              onChange={(e) => onUpdateSettings({ eye_care_interval_min: Number(e.target.value) })}
              className="bg-slate-900 border border-white/10 rounded-lg px-1.5 py-0.5 text-[10px] text-white"
            >
              <option value={15}>15 min</option>
              <option value={20}>20 min</option>
              <option value={30}>30 min</option>
              <option value={45}>45 min</option>
            </select>
          </div>
          <button
            type="button"
            onClick={onTriggerEyeBreak}
            className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/25 text-[10.5px] font-medium text-emerald-200 cursor-pointer"
          >
            Descansar agora (20s)
          </button>
        </div>
      </div>

      {/* Alongamento */}
      <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/[0.07] flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PersonStanding className="w-4 h-4 text-amber-300 shrink-0" />
            <div>
              <div className="text-xs font-semibold text-white">Pausa para alongamento</div>
              <div className="text-[10.5px] text-slate-400">
                Lembrete leve de postura, ombros e punhos
              </div>
            </div>
          </div>

          <input
            type="checkbox"
            checked={settings.stretch_enabled}
            onChange={(e) => onUpdateSettings({ stretch_enabled: e.target.checked })}
            className="accent-amber-400 w-3.5 h-3.5 cursor-pointer"
          />
        </div>

        <div className="flex items-center justify-between text-[11px]">
          <div className="flex items-center gap-1.5 text-slate-300">
            <span>Intervalo:</span>
            <select
              value={settings.stretch_interval_min}
              onChange={(e) => onUpdateSettings({ stretch_interval_min: Number(e.target.value) })}
              className="bg-slate-900 border border-white/10 rounded-lg px-1.5 py-0.5 text-[10px] text-white"
            >
              <option value={45}>45 min</option>
              <option value={60}>60 min</option>
              <option value={90}>90 min</option>
            </select>
          </div>
          <button
            type="button"
            onClick={onTriggerStretch}
            className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/25 text-[10.5px] font-medium text-amber-200 cursor-pointer"
          >
            Testar aviso
          </button>
        </div>
      </div>
    </div>
  );
};
