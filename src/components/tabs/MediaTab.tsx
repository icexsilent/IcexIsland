import React, { useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Headphones,
  Music2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import { AmbientMode, LyricsResult, MediaInfo, VolumeInfo } from "../../types";

interface MediaTabProps {
  media: MediaInfo;
  interpolatedPos: number;
  volume: VolumeInfo;
  lyrics: LyricsResult | null;
  lyricsLoading: boolean;
  activeLyricIndex: number;
  showLyrics: boolean;
  showVolume: boolean;
  showAmbient: boolean;
  onToggleShowLyrics: () => void;
  onToggleShowAmbient: () => void;
  onVolumeChange: (next: VolumeInfo) => void;
  ambientMode: AmbientMode;
  ambientPlaying: boolean;
  ambientVolume: number;
  onSelectAmbientMode: (mode: AmbientMode) => void;
  onToggleAmbient: () => void;
  onChangeAmbientVolume: (vol: number) => void;
}

function formatTime(secs: number): string {
  const s = Math.max(0, Math.floor(secs));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

const AMBIENT_OPTIONS: { id: AmbientMode; label: string }[] = [
  { id: "lofi", label: "Lo-fi Pad" },
  { id: "rain", label: "Chuva" },
  { id: "brown", label: "Brown Noise" },
  { id: "arctic", label: "Ártico" },
];

export const MediaTab: React.FC<MediaTabProps> = ({
  media,
  interpolatedPos,
  volume,
  lyrics,
  lyricsLoading,
  activeLyricIndex,
  showLyrics,
  showVolume,
  showAmbient,
  onToggleShowLyrics,
  onToggleShowAmbient,
  onVolumeChange,
  ambientMode,
  ambientPlaying,
  ambientVolume,
  onSelectAmbientMode,
  onToggleAmbient,
  onChangeAmbientVolume,
}) => {
  const activeLineRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeLineRef.current) {
      activeLineRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [activeLyricIndex]);

  const progress =
    media.duration_secs > 0
      ? Math.min(100, Math.max(0, (interpolatedPos / media.duration_secs) * 100))
      : 0;

  const handleSetVolume = async (val: number) => {
    try {
      const updated = await invoke<VolumeInfo>("set_volume", { level: val });
      onVolumeChange(updated);
    } catch {
      // ignora erro transitório
    }
  };

  const handleToggleMute = async () => {
    try {
      const updated = await invoke<VolumeInfo>("toggle_mute");
      onVolumeChange(updated);
    } catch {
      // ignora erro transitório
    }
  };

  return (
    <div className="flex flex-col gap-2.5 h-full">
      {/* Card Now Playing */}
      <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.07]">
        {media.has_media && media.thumbnail_base64 ? (
          <img
            src={media.thumbnail_base64}
            alt={media.title}
            className="w-12 h-12 rounded-xl object-cover border border-white/15 shrink-0"
          />
        ) : (
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-sky-500/30 to-blue-900/40 border border-sky-300/20 flex items-center justify-center shrink-0">
            <Music2 className="w-5 h-5 text-sky-300" />
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold text-white truncate">
            {media.has_media ? media.title : "Nenhuma mídia ativa"}
          </div>
          <div className="text-[11px] text-slate-400 truncate mt-0.5">
            {media.has_media
              ? media.artist || media.album || "Reproduzindo no Windows"
              : "Toque algo no Spotify, YouTube ou navegador"}
          </div>

          <div className="mt-1.5 flex items-center gap-2">
            <span className="text-[10px] tabular-nums text-slate-400">
              {formatTime(interpolatedPos)}
            </span>
            <div className="flex-1 h-1 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-sky-400 to-cyan-200 transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
            <span className="text-[10px] tabular-nums text-slate-400">
              {formatTime(media.duration_secs)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => void invoke("media_previous")}
            disabled={!media.has_media}
            className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-35 text-slate-200 cursor-pointer"
            title="Anterior"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void invoke("media_play_pause")}
            disabled={!media.has_media}
            className="p-2 rounded-full bg-sky-400/90 hover:bg-sky-300 disabled:opacity-35 text-slate-950 cursor-pointer transition-colors"
            title={media.is_playing ? "Pausar" : "Reproduzir"}
          >
            {media.is_playing ? (
              <Pause className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => void invoke("media_next")}
            disabled={!media.has_media}
            className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-35 text-slate-200 cursor-pointer"
            title="Próxima"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Volume Master */}
      {showVolume && (
        <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/[0.06]">
          <button
            type="button"
            onClick={() => void handleToggleMute()}
            className="text-sky-300 hover:text-white cursor-pointer"
            title={volume.muted ? "Ativar som" : "Silenciar"}
          >
            {volume.muted || volume.level === 0 ? (
              <VolumeX className="w-4 h-4 text-rose-400" />
            ) : volume.level < 50 ? (
              <Volume1 className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={100}
            value={volume.muted ? 0 : Math.round(volume.level)}
            onChange={(e) => void handleSetVolume(Number(e.target.value))}
            className="flex-1 accent-sky-400 h-1.5 cursor-pointer"
          />
          <span className="text-[11px] font-medium tabular-nums text-slate-300 w-9 text-right">
            {volume.muted ? "Mudo" : `${Math.round(volume.level)}%`}
          </span>
        </div>
      )}

      {/* Sons de Foco / Lo-fi integrados */}
      {showAmbient && (
        <div className="px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.06] flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[10.5px] font-semibold text-sky-200">
              <Headphones className="w-3.5 h-3.5" />
              <span>Sons de Foco / Lo-fi</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={5}
                max={100}
                value={Math.round(ambientVolume * 100)}
                onChange={(e) => onChangeAmbientVolume(Number(e.target.value) / 100)}
                className="w-16 accent-sky-400 h-1 cursor-pointer"
                title="Volume do som ambiente"
              />
              <button
                type="button"
                onClick={onToggleAmbient}
                className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold flex items-center gap-1 cursor-pointer ${
                  ambientPlaying
                    ? "bg-sky-400 text-slate-950"
                    : "bg-white/10 text-slate-200 hover:bg-white/18"
                }`}
              >
                {ambientPlaying ? <Pause className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5" />}
                <span>{ambientPlaying ? "Pausar" : "Tocar"}</span>
              </button>
              <button
                type="button"
                onClick={onToggleShowAmbient}
                className="text-[10px] text-slate-400 hover:text-white cursor-pointer ml-0.5"
                title="Ocultar Sons Lo-fi"
              >
                Ocultar
              </button>
            </div>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {AMBIENT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSelectAmbientMode(opt.id)}
                className={`py-1 rounded-lg text-[10px] cursor-pointer transition-colors ${
                  ambientMode === opt.id
                    ? "bg-sky-400/22 text-sky-100 border border-sky-300/30 font-medium"
                    : "bg-white/[0.03] text-slate-400 hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Letras Sincronizadas (Opcional) */}
      {showLyrics && (
        <div className="flex-1 min-h-0 rounded-2xl bg-white/[0.03] border border-white/[0.06] p-2.5 overflow-y-auto icex-scroll">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] uppercase tracking-wider text-sky-300/80 font-semibold">
              Letras sincronizadas
            </span>
            <button
              type="button"
              onClick={onToggleShowLyrics}
              className="text-[10px] text-slate-400 hover:text-white cursor-pointer"
            >
              Ocultar
            </button>
          </div>
          {!media.has_media ? (
            <div className="text-xs text-slate-500 text-center py-4">
              Inicie uma música para buscar a letra automaticamente.
            </div>
          ) : lyricsLoading ? (
            <div className="text-xs text-slate-400 text-center py-4">Buscando letra...</div>
          ) : lyrics && lyrics.synced.length > 0 ? (
            <div className="flex flex-col gap-1 py-1">
              {lyrics.synced.map((line, idx) => {
                const isActive = idx === activeLyricIndex;
                return (
                  <div
                    key={`${line.time_secs}-${idx}`}
                    ref={isActive ? activeLineRef : null}
                    className={`text-xs leading-relaxed transition-all duration-200 ${
                      isActive
                        ? "text-white font-semibold scale-[1.01] origin-left"
                        : idx < activeLyricIndex
                          ? "text-slate-500"
                          : "text-slate-300/75"
                    }`}
                  >
                    {line.text || "♪"}
                  </div>
                );
              })}
            </div>
          ) : lyrics?.plain_lyrics ? (
            <pre className="text-[11px] text-slate-300 whitespace-pre-wrap font-sans leading-relaxed">
              {lyrics.plain_lyrics}
            </pre>
          ) : (
            <div className="text-xs text-slate-500 text-center py-4">
              Letra não encontrada para esta faixa.
            </div>
          )}
        </div>
      )}

      {/* Barra discreta de extras ocultos */}
      {(!showAmbient || !showLyrics) && (
        <div className="flex items-center gap-1.5 mt-auto pt-0.5">
          {!showAmbient && (
            <button
              type="button"
              onClick={onToggleShowAmbient}
              className="px-2.5 py-1 rounded-full bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.07] text-[10.5px] text-slate-400 hover:text-sky-200 cursor-pointer transition-colors"
            >
              + Lo-fi
            </button>
          )}
          {!showLyrics && (
            <button
              type="button"
              onClick={onToggleShowLyrics}
              className="px-2.5 py-1 rounded-full bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.07] text-[10.5px] text-slate-400 hover:text-sky-200 cursor-pointer transition-colors"
            >
              + Letras
            </button>
          )}
        </div>
      )}
    </div>
  );
};
