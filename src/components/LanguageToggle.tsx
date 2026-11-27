"use client";

import { useLocale } from "@/lib/i18n";

interface LanguageToggleProps {
  compact?: boolean;
}

export function LanguageToggle({ compact = false }: LanguageToggleProps) {
  const { locale, toggleLocale } = useLocale();
  const isKo = locale === "ko";

  return (
    <button
      type="button"
      onClick={toggleLocale}
      aria-label={isKo ? "Switch language to English" : "한국어로 전환"}
      title={isKo ? "Switch to English" : "한국어로 변경"}
      className={`inline-flex items-center gap-1 border border-white/15 bg-black/55 font-bold transition hover:border-red-500/50 hover:bg-white/10 ${
        compact
          ? "rounded-lg px-2 py-1 text-[11px]"
          : "rounded-xl px-2.5 py-1.5 text-xs"
      }`}
    >
      <span className={isKo ? "text-red-400" : "text-zinc-500"}>한</span>
      <span className="text-zinc-600">/</span>
      <span className={!isKo ? "text-red-400" : "text-zinc-500"}>EN</span>
    </button>
  );
}
