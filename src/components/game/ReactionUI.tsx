"use client";

import { useEffect, useState } from "react";
import { REACTION_LABELS, useLocale } from "@/lib/i18n";
import { REACTION_OPTIONS } from "@/lib/reactions";
import type { PlayerReaction, ReactionKey } from "@/types/game";

const REACTION_TTL_MS = 3200;

export function ReactionBubble({
  reaction,
  position = "top",
}: {
  reaction?: PlayerReaction;
  position?: "top" | "inline";
}) {
  const { locale } = useLocale();
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    if (!reaction) return;
    const remaining = REACTION_TTL_MS - (Date.now() - reaction.timestamp);
    if (remaining <= 0) return;

    const frameId = window.requestAnimationFrame(() => {
      setActiveId(reaction.id);
    });
    const timerId = window.setTimeout(() => {
      setActiveId((prev) => (prev === reaction.id ? null : prev));
    }, remaining);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(timerId);
    };
  }, [reaction]);

  if (!reaction || activeId !== reaction.id) {
    return null;
  }

  const label = REACTION_LABELS[locale][reaction.key] ?? reaction.label;

  if (position === "inline") {
    return (
      <span
        key={reaction.id}
        aria-label={label}
        className="inline-flex items-center justify-center rounded-full border border-red-400/50 bg-red-950/90 px-2 py-0.5 shadow-lg"
      >
        <span className="text-base leading-none">{reaction.emoji}</span>
      </span>
    );
  }

  return (
    <div
      key={reaction.id}
      aria-label={label}
      className="animate-reaction-pop pointer-events-none absolute -top-11 left-1/2 z-30 flex h-9 w-9 items-center justify-center rounded-full border border-red-400/60 bg-zinc-950/95 shadow-[0_8px_22px_rgba(220,38,38,0.45)]"
    >
      <span className="text-xl leading-none">{reaction.emoji}</span>
      <span className="absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 border-r border-b border-red-400/60 bg-zinc-950" />
    </div>
  );
}

export function ReactionBar({
  onSelect,
  compact = false,
}: {
  onSelect: (key: ReactionKey) => void;
  compact?: boolean;
}) {
  const { locale, isEn } = useLocale();
  const [coolingDown, setCoolingDown] = useState(false);

  const handleClick = (key: ReactionKey) => {
    if (coolingDown) return;
    setCoolingDown(true);
    onSelect(key);
    window.setTimeout(() => setCoolingDown(false), 600);
  };

  return (
    <div className="flex items-center gap-1">
      {REACTION_OPTIONS.map((item) => {
        const label = REACTION_LABELS[locale][item.key] ?? item.label;
        return (
          <button
            key={item.key}
            type="button"
            disabled={coolingDown}
            onClick={() => handleClick(item.key)}
            title={label}
            aria-label={isEn ? `Send ${label} emoji` : `${label} 이모지 보내기`}
            className={`flex items-center justify-center rounded-lg border border-white/15 bg-black/60 transition hover:-translate-y-0.5 hover:border-red-400/70 hover:bg-red-950/60 active:scale-95 disabled:opacity-50 ${
              compact ? "h-7 w-7 text-sm" : "h-9 w-9 text-lg"
            }`}
          >
            <span className="leading-none">{item.emoji}</span>
          </button>
        );
      })}
    </div>
  );
}
