"use client";

export function DevilsChipIcon({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
    >
      {/* 외곽 칩 바디 */}
      <circle
        cx="32"
        cy="32"
        r="29"
        className="fill-red-950 stroke-red-500"
        strokeWidth="3"
      />
      {/* 가장자리 카지노 칩 노치 8개 */}
      <g className="stroke-zinc-100" strokeWidth="4" strokeLinecap="round">
        <line x1="32" y1="4" x2="32" y2="9" />
        <line x1="32" y1="55" x2="32" y2="60" />
        <line x1="4" y1="32" x2="9" y2="32" />
        <line x1="55" y1="32" x2="60" y2="32" />
        <line x1="12" y1="12" x2="15.5" y2="15.5" />
        <line x1="48.5" y1="48.5" x2="52" y2="52" />
        <line x1="52" y1="12" x2="48.5" y2="15.5" />
        <line x1="15.5" y1="48.5" x2="12" y2="52" />
      </g>
      {/* 내측 링 */}
      <circle
        cx="32"
        cy="32"
        r="20"
        className="fill-zinc-950 stroke-red-400/70"
        strokeWidth="1.5"
        strokeDasharray="3 2"
      />
      {/* 중앙 Devil's D 엠블럼 */}
      <text
        x="32"
        y="40"
        textAnchor="middle"
        className="fill-white font-serif text-[24px] font-black"
      >
        D
      </text>
    </svg>
  );
}

export function DealerAvatar({ className = "h-16 w-16" }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
      {/* 다이아몬드 머리/얼굴 */}
      <polygon
        points="40,6 52,20 40,34 28,20"
        className="fill-rose-100/95 stroke-zinc-900"
        strokeWidth="1.5"
      />
      {/* 다크 헤어 */}
      <polygon points="40,6 52,19 40,14 28,19" className="fill-zinc-950" />
      {/* 역삼각형 턱시도 상체 */}
      <polygon
        points="16,38 64,38 40,74"
        className="fill-zinc-950 stroke-red-500/80"
        strokeWidth="2"
      />
      {/* 셔츠 V라인 */}
      <polygon points="31,38 49,38 40,56" className="fill-zinc-100" />
      {/* 크림슨 나비넥타이 */}
      <polygon points="34,40 40,43 34,46" className="fill-red-600" />
      <polygon points="46,40 40,43 46,46" className="fill-red-600" />
      <circle cx="40" cy="43" r="2" className="fill-red-400" />
    </svg>
  );
}

export function PlayerAvatar({
  seatNumber,
  isMe = false,
  isTurn = false,
  eliminated = false,
  folded = false,
  className = "h-11 w-11",
}: {
  seatNumber: number;
  isMe?: boolean;
  isTurn?: boolean;
  eliminated?: boolean;
  folded?: boolean;
  className?: string;
}) {
  const accentStroke = eliminated
    ? "stroke-zinc-700"
    : isTurn
      ? "stroke-red-400"
      : isMe
        ? "stroke-zinc-100"
        : "stroke-red-500/60";

  const bodyFill = eliminated
    ? "fill-zinc-900"
    : isMe
      ? "fill-red-900"
      : seatNumber % 2 === 0
        ? "fill-zinc-900"
        : "fill-red-950";

  return (
    <svg
      viewBox="0 0 64 64"
      className={`${className} ${folded || eliminated ? "opacity-45" : ""}`}
      aria-hidden="true"
    >
      {/* 기하학적 다이아몬드 얼굴 */}
      <polygon
        points="32,5 43,17 32,29 21,17"
        className="fill-rose-100/90 stroke-zinc-900"
        strokeWidth="1.5"
      />
      {/* 헤어 컷 */}
      <polygon
        points="32,5 43,16 32,12 21,16"
        className={isMe ? "fill-red-600" : "fill-zinc-950"}
      />
      {/* 역삼각형 상체 (데블스 플랜 시그니처 스타일) */}
      <polygon
        points="11,33 53,33 32,60"
        className={`${bodyFill} ${accentStroke}`}
        strokeWidth="2"
      />
      {/* 깃 포인트 */}
      <polygon
        points="26,33 38,33 32,44"
        className={isTurn ? "fill-red-500" : "fill-white/15"}
      />
    </svg>
  );
}
