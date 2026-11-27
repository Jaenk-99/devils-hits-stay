"use client";

import { GameRulesContent } from "@/components/game/GameRulesContent";
import { useLocale } from "@/lib/i18n";
import type { CardValue } from "@/types/game";

interface DeckGuideModalProps {
  open: boolean;
  onClose: () => void;
  visibleCardCounts?: Partial<Record<CardValue, number>>;
}

export function DeckGuideModal({
  open,
  onClose,
  visibleCardCounts,
}: DeckGuideModalProps) {
  const { isEn } = useLocale();

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-red-500/25 bg-[#12080a] p-6 text-left shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <h2 className="text-xl font-extrabold text-white">
              {isEn
                ? "Devil's Hits Stay — Rules & Deck"
                : "Devil's Hits Stay 게임 도움말"}
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              {isEn
                ? "Game rules, round flow, and 35-card deck breakdown"
                : "게임 규칙, 라운드 흐름 및 35장 카드 구성표"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/15 px-3.5 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-white/10"
          >
            {isEn ? "Close" : "닫기"}
          </button>
        </div>

        <GameRulesContent visibleCardCounts={visibleCardCounts} compact />
      </div>
    </div>
  );
}
