import React, { useId, useState } from "react";
import { MascotMood } from "../types";

interface IcexMascotProps {
  mood: MascotMood;
  size?: number;
}

export const IcexMascot: React.FC<IcexMascotProps> = ({ mood, size = 24 }) => {
  const uid = useId().replace(/:/g, "");
  const [hovered, setHovered] = useState(false);

  const motionClass =
    mood === "celebrate"
      ? "animate-icex-celebrate"
      : mood === "music"
        ? "animate-icex-groove"
        : mood === "alert"
          ? "animate-icex-alert"
          : mood === "sleep"
            ? "animate-icex-sleep"
            : "animate-icex-float";

  const glowColor =
    mood === "celebrate"
      ? "rgba(52, 211, 153, 0.7)"
      : mood === "hydrate"
        ? "rgba(56, 189, 248, 0.7)"
        : mood === "alert"
          ? "rgba(251, 191, 36, 0.55)"
          : mood === "ai"
            ? "rgba(56, 189, 248, 0.65)"
            : mood === "focus"
              ? "rgba(14, 165, 233, 0.55)"
              : mood === "music"
                ? "rgba(125, 211, 252, 0.6)"
                : "rgba(125, 211, 252, 0.32)";

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 ${motionClass}`}
      style={{
        width: size,
        height: size,
        filter: `drop-shadow(0 0 6px ${glowColor})`,
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      title="Icex Mascote"
    >
      <svg
        viewBox="0 0 64 64"
        width={size}
        height={size}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id={`iceBody-${uid}`} x1="12" y1="6" x2="52" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F0FBFF" />
            <stop offset="32%" stopColor="#A5E8FF" />
            <stop offset="72%" stopColor="#3B9AE1" />
            <stop offset="100%" stopColor="#124A87" />
          </linearGradient>

          <linearGradient id={`iceTop-${uid}`} x1="32" y1="6" x2="32" y2="30" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#BAE6FD" stopOpacity="0.18" />
          </linearGradient>

          <linearGradient id={`iceSide-${uid}`} x1="32" y1="24" x2="56" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7DD3FC" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#0A2647" stopOpacity="0.45" />
          </linearGradient>

          <linearGradient id={`xNavy-${uid}`} x1="20" y1="18" x2="44" y2="46" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0E2E54" />
            <stop offset="55%" stopColor="#06172E" />
            <stop offset="100%" stopColor="#030D1C" />
          </linearGradient>
        </defs>

        {mood === "focus" && (
          <circle
            cx="32"
            cy="32"
            r="29"
            stroke="#38BDF8"
            strokeWidth="2"
            strokeDasharray="6 4"
            opacity="0.85"
          />
        )}

        {mood === "ai" && (
          <g className="animate-icex-orbit">
            <circle cx="32" cy="32" r="28.5" stroke="#7DD3FC" strokeWidth="1.2" strokeDasharray="3 7" opacity="0.55" />
            <circle cx="32" cy="3.5" r="2.6" fill="#E0F2FE" />
            <circle cx="57" cy="46" r="2.1" fill="#38BDF8" />
          </g>
        )}

        {mood === "alert" && (
          <circle cx="32" cy="32" r="28.5" stroke="#FBBF24" strokeWidth="2" opacity="0.78" />
        )}

        {mood === "celebrate" && (
          <g>
            <path d="M10 12L12 7L14 12L19 14L14 16L12 21L10 16L5 14Z" fill="#6EE7B7" className="animate-icex-sparkle" />
            <path d="M51 9L52.5 5L54 9L58 10.5L54 12L52.5 16L51 12L47 10.5Z" fill="#FDE047" className="animate-icex-sparkle" />
            <circle cx="54" cy="48" r="2.5" fill="#7DD3FC" className="animate-icex-sparkle" />
          </g>
        )}

        {mood === "hydrate" && (
          <g>
            <circle cx="32" cy="32" r="28.5" stroke="#38BDF8" strokeWidth="1.6" opacity="0.6" />
            <path
              d="M54 9C54 9 59 15.2 59 18.2C59 21 56.8 23.2 54 23.2C51.2 23.2 49 21 49 18.2C49 15.2 54 9 54 9Z"
              fill="#38BDF8"
              stroke="#E0F2FE"
              strokeWidth="1"
            />
          </g>
        )}

        {/* Corpo do Cubo de Gelo Hexagonal Arredondado */}
        <path
          d="M32 6.5C35.2 6.5 46.8 12.2 50.4 15.6C53.7 18.8 55 24.4 55 32C55 39.6 53.7 45.2 50.4 48.4C46.8 51.8 35.2 57.5 32 57.5C28.8 57.5 17.2 51.8 13.6 48.4C10.3 45.2 9 39.6 9 32C9 24.4 10.3 18.8 13.6 15.6C17.2 12.2 28.8 6.5 32 6.5Z"
          fill={`url(#iceBody-${uid})`}
          stroke="#E0F7FF"
          strokeOpacity="0.78"
          strokeWidth="1.5"
        />

        <path d="M32 7.5L51.5 17.5L32 28.2L12.5 17.5L32 7.5Z" fill={`url(#iceTop-${uid})`} />
        <path d="M32 28.2L53.8 19.5V45.8L32 56.2V28.2Z" fill={`url(#iceSide-${uid})`} />
        <path
          d="M15.5 17.5C19 14.5 27.5 10.2 32 9.5"
          stroke="#FFFFFF"
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity="0.72"
        />

        {/* Emblema central "X" azul-marinho */}
        <path
          d="M20.2 20.4H27.4L32 27.2L36.6 20.4H43.8L35.7 31.8L44.2 44.2H36.8L32 36.8L27.2 44.2H19.8L28.3 31.8L20.2 20.4Z"
          fill={`url(#xNavy-${uid})`}
          stroke="#9BE7FF"
          strokeOpacity="0.65"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />

        {/* Olhos expressivos */}
        {mood === "sleep" ? (
          <g>
            <path d="M22.5 20.5Q25 22.5 27.5 20.5" stroke="#BAE6FD" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M36.5 20.5Q39 22.5 41.5 20.5" stroke="#BAE6FD" strokeWidth="1.8" strokeLinecap="round" />
            <text x="46" y="16" fill="#BAE6FD" fontSize="8" fontWeight="700" className="animate-icex-zzz-1">
              z
            </text>
            <text x="51" y="11" fill="#E0F2FE" fontSize="6.5" fontWeight="700" className="animate-icex-zzz-2">
              z
            </text>
          </g>
        ) : mood === "celebrate" ? (
          <g>
            <path d="M22 21.5Q24.5 18 27 21.5" stroke="#E0F7FF" strokeWidth="2" strokeLinecap="round" />
            <path d="M37 21.5Q39.5 18 42 21.5" stroke="#E0F7FF" strokeWidth="2" strokeLinecap="round" />
          </g>
        ) : (
          <g className={mood === "ai" ? "animate-icex-eyes-scan" : "animate-icex-blink"}>
            <ellipse
              cx="24.5"
              cy="20.6"
              rx="2.1"
              ry={mood === "focus" ? 1.5 : 2.3}
              fill="#E0F7FF"
            />
            {hovered ? (
              <path d="M37 20.8Q39.5 18.8 42 20.8" stroke="#E0F7FF" strokeWidth="1.9" strokeLinecap="round" />
            ) : (
              <ellipse
                cx="39.5"
                cy="20.6"
                rx="2.1"
                ry={mood === "focus" ? 1.5 : 2.3}
                fill="#E0F7FF"
              />
            )}
          </g>
        )}
      </svg>
    </div>
  );
};
