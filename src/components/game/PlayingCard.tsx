"use client";

import { useState } from "react";
import { useLocale } from "@/lib/i18n";
import type { Card } from "@/types/game";

interface PlayingCardProps {
  card?: Card;
  faceDown?: boolean;
  /** true일 경우 평소에는 뒷면으로 보이고, hover(모바일은 길게 누르기) 시 3D 플립으로 앞면 표시 */
  peekOnHover?: boolean;
  /** 외부에서 강제로 앞면을 열어둘 때 (예: 전체 엿보기 버튼 hover) */
  forcePeek?: boolean;
  onPeekChange?: (peeking: boolean) => void;
  badge?: string;
  badgeTone?: "red" | "light" | "amber" | "dark";
  selected?: boolean;
  interactive?: boolean;
  compact?: boolean;
  size?: "mini" | "compact" | "default";
  onClick?: () => void;
}

const BADGE_STYLES = {
  red: "bg-red-600 text-white",
  light: "bg-zinc-100 text-zinc-950",
  amber: "bg-amber-400 text-amber-950",
  dark: "border border-white/20 bg-zinc-900 text-zinc-100",
};

export function PlayingCard({
  card,
  faceDown = false,
  peekOnHover = false,
  forcePeek = false,
  onPeekChange,
  badge,
  badgeTone = "red",
  selected = false,
  interactive = false,
  compact = false,
  size,
  onClick,
}: PlayingCardProps) {
  const { isEn } = useLocale();
  const [hovered, setHovered] = useState(false);

  const resolvedSize = size ?? (compact ? "compact" : "default");

  const sizeClass =
    resolvedSize === "mini"
      ? "h-14 w-10 rounded-lg text-base"
      : resolvedSize === "compact"
        ? "h-20 w-14 rounded-xl text-xl"
        : "h-24 w-[68px] sm:h-[104px] sm:w-[74px] rounded-xl text-2xl sm:text-3xl";

  const cornerTextClass =
    resolvedSize === "mini"
      ? "text-[8px] top-0.5 left-1"
      : resolvedSize === "compact"
        ? "text-[10px] top-1 left-1.5"
        : "text-[11px] top-1.5 left-2";

  const cornerBottomClass =
    resolvedSize === "mini"
      ? "text-[8px] right-1 bottom-0.5"
      : resolvedSize === "compact"
        ? "text-[10px] right-1.5 bottom-1"
        : "text-[11px] right-2 bottom-1.5";

  const badgeEl = badge ? (
    <span
      className={`pointer-events-none absolute -top-2 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full font-bold shadow ${
        resolvedSize === "mini"
          ? "px-1.5 py-0 text-[8px]"
          : "px-2 py-0.5 text-[10px]"
      } ${BADGE_STYLES[badgeTone]}`}
    >
      {badge}
    </span>
  ) : null;

  const setPeeking = (next: boolean) => {
    setHovered(next);
    onPeekChange?.(next);
  };

  // 3D 호버 엿보기 모드 (내 비공개 패 전용)
  if (peekOnHover && card) {
    const isFlipped = forcePeek || hovered;
    const isNegative = card.value < 0;
    const frontSurfaceClass = isNegative
      ? "border-red-500/80 bg-gradient-to-br from-red-950 via-red-900 to-black text-red-100"
      : "border-zinc-300 bg-gradient-to-br from-white via-zinc-50 to-zinc-200 text-zinc-950";
    const label = `${card.value}`;

    const selectedRing = selected
      ? "ring-3 ring-red-500 shadow-[0_0_22px_rgba(239,68,68,0.6)]"
      : "";

    const Tag = interactive ? "button" : "div";

    return (
      <Tag
        type={interactive ? "button" : undefined}
        onClick={interactive ? onClick : undefined}
        onMouseEnter={() => setPeeking(true)}
        onMouseLeave={() => setPeeking(false)}
        onTouchStart={() => setPeeking(true)}
        onTouchEnd={() => setPeeking(false)}
        onTouchCancel={() => setPeeking(false)}
        className={`relative select-none [perspective:750px] ${sizeClass} ${
          interactive ? "cursor-pointer" : "cursor-zoom-in"
        } ${selected ? "-translate-y-2 transition-transform duration-150" : "transition-transform duration-150"}`}
      >
        {badgeEl}
        <div
          className={`relative h-full w-full transition-transform duration-300 ease-out [transform-style:preserve-3d] ${
            isFlipped
              ? "[transform:rotateY(180deg)_translateY(-4px)]"
              : "[transform:rotateY(0deg)]"
          }`}
        >
          {/* 뒷면 (평소 상태) */}
          <div
            className={`absolute inset-0 flex flex-col items-center justify-center rounded-xl border border-red-500/45 bg-gradient-to-br from-red-950 via-zinc-950 to-black shadow-md [backface-visibility:hidden] ${selectedRing}`}
          >
            <div className="absolute inset-1 rounded-lg border border-dashed border-red-500/30" />
            <span className="text-[11px] font-black tracking-widest text-red-400/85">
              D·H·S
            </span>
            <span className="mt-1 text-[9px] font-semibold text-zinc-400">
              {isEn ? "PEEK" : "살짝 보기"}
            </span>
          </div>

          {/* 앞면 (호버/터치 홀드 시 3D 플립으로 공개) */}
          <div
            className={`absolute inset-0 flex flex-col items-center justify-center rounded-xl border-2 font-extrabold shadow-xl [backface-visibility:hidden] [transform:rotateY(180deg)] ${frontSurfaceClass} ${selectedRing}`}
          >
            <span
              className={`absolute font-mono font-bold opacity-75 ${cornerTextClass}`}
            >
              {label}
            </span>
            <span className="tracking-tight">{label}</span>
            <span
              className={`absolute font-mono font-bold opacity-75 ${cornerBottomClass}`}
            >
              {label}
            </span>
          </div>
        </div>
      </Tag>
    );
  }

  if (faceDown || !card) {
    return (
      <div
        className={`relative flex select-none flex-col items-center justify-center border border-red-500/35 bg-gradient-to-br from-red-950 via-zinc-950 to-black shadow-md ${sizeClass}`}
      >
        <div className="absolute inset-1 rounded-md border border-dashed border-red-500/25" />
        <span
          className={`font-black tracking-widest text-red-400/75 ${
            resolvedSize === "mini" ? "text-[8px]" : "text-[10px]"
          }`}
        >
          D·H·S
        </span>
      </div>
    );
  }

  const isNegative = card.value < 0;

  const surfaceClass = isNegative
    ? "border-red-500/80 bg-gradient-to-br from-red-950 via-red-900 to-black text-red-100"
    : "border-zinc-300 bg-gradient-to-br from-white via-zinc-50 to-zinc-200 text-zinc-950";

  const label = `${card.value}`;

  const interactiveClass = interactive
    ? "cursor-pointer transition-all duration-150 hover:-translate-y-1.5 hover:shadow-xl"
    : "";

  const selectedClass = selected
    ? "-translate-y-2 ring-3 ring-red-500 shadow-[0_0_20px_rgba(239,68,68,0.55)]"
    : "";

  const Tag = interactive ? "button" : "div";

  return (
    <Tag
      type={interactive ? "button" : undefined}
      onClick={interactive ? onClick : undefined}
      className={`relative flex select-none flex-col items-center justify-center border-2 font-extrabold shadow-md ${sizeClass} ${surfaceClass} ${interactiveClass} ${selectedClass}`}
    >
      <span
        className={`absolute font-mono font-bold opacity-75 ${cornerTextClass}`}
      >
        {label}
      </span>
      <span className="tracking-tight">{label}</span>
      <span
        className={`absolute font-mono font-bold opacity-75 ${cornerBottomClass}`}
      >
        {label}
      </span>

      {badgeEl}
    </Tag>
  );
}
