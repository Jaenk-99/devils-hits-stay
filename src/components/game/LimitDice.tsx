"use client";

import { useEffect, useState } from "react";

interface LimitDiceProps {
  targetNumber: number | null;
  min?: number;
  max?: number;
  size?: "sm" | "md";
}

const ROLL_INTERVAL_MS = 75;
const ROLL_DURATION_MS = 780;

export function LimitDice({
  targetNumber,
  min = 5,
  max = 12,
  size = "md",
}: LimitDiceProps) {
  const [rollState, setRollState] = useState<{
    rolling: boolean;
    display: number | null;
  }>(() => ({
    rolling: targetNumber !== null,
    display: targetNumber,
  }));

  useEffect(() => {
    if (targetNumber === null) return;

    const faces = Array.from({ length: max - min + 1 }, (_, i) => min + i);

    const intervalId = window.setInterval(() => {
      const randomFace = faces[Math.floor(Math.random() * faces.length)];
      setRollState({
        rolling: true,
        display: randomFace,
      });
    }, ROLL_INTERVAL_MS);

    const timeoutId = window.setTimeout(() => {
      window.clearInterval(intervalId);
      setRollState({
        rolling: false,
        display: targetNumber,
      });
    }, ROLL_DURATION_MS);

    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(timeoutId);
    };
  }, [targetNumber, min, max]);

  const shownValue =
    targetNumber === null ? "-" : (rollState.display ?? targetNumber);

  const boxClass = size === "sm" ? "h-12 w-12" : "h-14 w-14";
  const textClass = size === "sm" ? "text-lg" : "text-2xl";

  return (
    <div className={`relative flex items-center justify-center ${boxClass}`}>
      <div
        className={`relative flex items-center justify-center ${boxClass} ${
          rollState.rolling ? "animate-d8-roll" : "animate-limit-pop"
        }`}
      >
        <svg
          viewBox="0 0 100 100"
          className="h-full w-full drop-shadow-[0_4px_14px_rgba(220,38,38,0.55)]"
          aria-hidden="true"
        >
          <polygon
            points="50,4 94,50 50,96 6,50"
            className={
              rollState.rolling
                ? "fill-red-900 stroke-red-300"
                : "fill-zinc-950 stroke-red-500"
            }
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          <polygon
            points="50,14 82,66 18,66"
            className="fill-red-700/40 stroke-red-400/55"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <line
            x1="50"
            y1="4"
            x2="50"
            y2="14"
            className="stroke-red-400/55"
            strokeWidth="2"
          />
          <line
            x1="6"
            y1="50"
            x2="18"
            y2="66"
            className="stroke-red-400/55"
            strokeWidth="2"
          />
          <line
            x1="94"
            y1="50"
            x2="82"
            y2="66"
            className="stroke-red-400/55"
            strokeWidth="2"
          />
          <line
            x1="50"
            y1="96"
            x2="18"
            y2="66"
            className="stroke-red-500/35"
            strokeWidth="1.5"
          />
          <line
            x1="50"
            y1="96"
            x2="82"
            y2="66"
            className="stroke-red-500/35"
            strokeWidth="1.5"
          />
        </svg>

        <span
          className={`absolute inset-0 flex items-center justify-center pt-0.5 font-mono font-black tracking-tight ${textClass} ${
            rollState.rolling ? "text-red-200" : "text-white"
          }`}
        >
          {shownValue}
        </span>
      </div>
    </div>
  );
}
