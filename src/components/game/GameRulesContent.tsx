"use client";

import { DECK_COMPOSITION } from "@/lib/game-engine";
import { useLocale } from "@/lib/i18n";
import type { CardValue } from "@/types/game";

interface GameRulesContentProps {
  visibleCardCounts?: Partial<Record<CardValue, number>>;
  compact?: boolean;
}

const ROUND_STEPS_KO = [
  {
    step: "01",
    title: "기본 베팅 & 8면 주사위",
    desc: "모든 생존 플레이어가 기본 베팅(1칩, 10라운드마다 +1 증가)을 제출한 뒤, 5~12가 적힌 8면 주사위로 이번 라운드의 한계 숫자를 추첨합니다.",
    tone: "text-red-400 border-red-500/30 bg-red-950/30",
  },
  {
    step: "02",
    title: "3장 지급 & 1장 동시 공개",
    desc: "매 라운드 35장 덱을 새로 섞어 3장씩 받습니다. 본인만 확인한 뒤 1장을 선택하면 모든 플레이어가 동시에 공개합니다.",
    tone: "text-zinc-300 border-white/15 bg-zinc-950/70",
  },
  {
    step: "03",
    title: "1차 베팅",
    desc: "선 플레이어부터 체크(0칩)/콜, 레이즈, 포기 중 선택합니다. 레이즈 최대치는 포기하지 않은 참여자 중 가장 적은 보유 칩 수를 넘을 수 없습니다.",
    tone: "text-red-300 border-red-500/25 bg-red-950/20",
  },
  {
    step: "04",
    title: "Hit / Stay (추가 카드)",
    desc: "1차 베팅 참여자들이 선부터 돌아가며 공개 추가 카드를 받거나(Hit) 멈춥니다(Stay). 한 번 Stay하면 해당 라운드에서 다시 Hit할 수 없으며, 한계 숫자를 초과해도 숨긴 채 2차 베팅 블러핑이 가능합니다.",
    tone: "text-zinc-200 border-white/15 bg-zinc-950/70",
  },
  {
    step: "05",
    title: "2차 베팅 & 쇼다운",
    desc: "추가 카드가 모두 소진되거나 전원 Stay 시 2차 베팅을 진행합니다. 종료 후 참여자 전원의 카드를 공개해 승자가 팟의 칩을 모두 가져갑니다.",
    tone: "text-red-400 border-red-500/30 bg-red-950/30",
  },
];

const ROUND_STEPS_EN = [
  {
    step: "01",
    title: "Ante & 8-Sided Die",
    desc: "All surviving players post the ante (1 chip, +1 every 10 rounds), then an 8-sided die rolls this round's Limit Number from 5 to 12.",
    tone: "text-red-400 border-red-500/30 bg-red-950/30",
  },
  {
    step: "02",
    title: "Deal 3 & Simultaneous Reveal",
    desc: "The 35-card deck is freshly shuffled each round and every player gets 3 private cards. Choose 1 card to reveal simultaneously.",
    tone: "text-zinc-300 border-white/15 bg-zinc-950/70",
  },
  {
    step: "03",
    title: "1st Betting Round",
    desc: "Starting from the first player, choose Check/Call, Raise, or Fold. The max raise cannot exceed the smallest chip stack among active players.",
    tone: "text-red-300 border-red-500/25 bg-red-950/20",
  },
  {
    step: "04",
    title: "Hit / Stay (Extra Cards)",
    desc: "Active players take turns drawing a face-up extra card (Hit) or stopping (Stay). Once you Stay, you cannot Hit again this round—and even if you bust, you may bluff into Betting 2.",
    tone: "text-zinc-200 border-white/15 bg-zinc-950/70",
  },
  {
    step: "05",
    title: "2nd Betting & Showdown",
    desc: "When the deck runs out or everyone stays, Betting 2 begins. Afterward, remaining players reveal all cards and the winner takes the entire pot.",
    tone: "text-red-400 border-red-500/30 bg-red-950/30",
  },
];

export function GameRulesContent({
  visibleCardCounts,
  compact = false,
}: GameRulesContentProps) {
  const { isEn } = useLocale();
  const roundSteps = isEn ? ROUND_STEPS_EN : ROUND_STEPS_KO;

  return (
    <div className={compact ? "space-y-5" : "space-y-6"}>
      {/* 핵심 요약 4칸 */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-2xl border border-red-500/20 bg-black/45 p-3.5">
          <p className="text-[11px] font-semibold text-red-400">
            {isEn ? "Players" : "참여 인원"}
          </p>
          <p className="mt-1 text-base font-extrabold text-white">
            {isEn ? "2 – 5 Players" : "2 ~ 5명"}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            {isEn
              ? "Random start order · 1st rotates"
              : "시작 시 랜덤 순서 · 매 라운드 선 이동"}
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-black/45 p-3.5">
          <p className="text-[11px] font-semibold text-amber-300">
            {isEn ? "Chips & Ante" : "칩 & 앤티"}
          </p>
          <p className="mt-1 text-base font-extrabold text-white">
            {isEn ? "30 Starting" : "기본 30칩"}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            {isEn
              ? "Ante 1 chip · +1 every 10 rounds"
              : "기본 베팅 1칩 · 10R마다 +1 증가"}
          </p>
        </div>
        <div className="rounded-2xl border border-red-500/20 bg-black/45 p-3.5">
          <p className="text-[11px] font-semibold text-red-400">
            {isEn ? "Limit Number" : "한계 숫자"}
          </p>
          <p className="mt-1 text-base font-extrabold text-white">5 ~ 12</p>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            {isEn
              ? "Random d8 roll every round"
              : "매 라운드 8면 주사위 랜덤 추첨"}
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-black/45 p-3.5">
          <p className="text-[11px] font-semibold text-zinc-300">
            {isEn ? "Objective" : "최종 목표"}
          </p>
          <p className="mt-1 text-base font-extrabold text-white">
            {isEn ? "Last Survivor" : "최후의 1인"}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            {isEn
              ? "Eliminated immediately at 0 chips"
              : "칩을 모두 잃으면 즉시 탈락"}
          </p>
        </div>
      </div>

      {/* 35장 카드 구성표 */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-red-400">
            {isEn
              ? "Deck Breakdown (35 Cards · Reshuffled Each Round)"
              : "카드 덱 구성 (총 35장 · 매 라운드 재셔플)"}
          </h3>
          <span className="text-[11px] text-zinc-400">
            {isEn ? (
              <>
                Use <strong className="text-red-400">seven -1 cards</strong> to
                lower your sum
              </>
            ) : (
              <>
                <strong className="text-red-400">-1 카드 7장</strong>으로 합을
                낮출 수 있습니다
              </>
            )}
          </span>
        </div>
        <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-8">
          {DECK_COMPOSITION.map(({ value, count }) => {
            const seen = visibleCardCounts?.[value] ?? 0;
            return (
              <div
                key={value}
                className={`rounded-xl border p-2.5 text-center ${
                  value < 0
                    ? "border-red-500/50 bg-red-950/60"
                    : "border-white/10 bg-zinc-950/80"
                }`}
              >
                <p className="font-mono text-lg font-black text-white">
                  {value}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-zinc-300">
                  {isEn ? `×${count}` : `${count}장`}
                </p>
                {visibleCardCounts && (
                  <p className="mt-1 text-[10px] font-semibold text-red-300">
                    {isEn ? `Open ${seen}` : `공개 ${seen}`}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 라운드 진행 흐름 */}
      <div>
        <h3 className="text-sm font-bold text-zinc-100">
          {isEn ? "Round Flow" : "라운드 진행 순서"}
        </h3>
        <div className="mt-3 flex flex-col gap-2.5">
          {roundSteps.map((item) => (
            <div
              key={item.step}
              className={`flex flex-col gap-1.5 rounded-2xl border px-4 py-3.5 sm:flex-row sm:items-start sm:gap-4 ${item.tone}`}
            >
              <span className="inline-flex w-fit shrink-0 items-center rounded-lg border border-current/25 bg-black/35 px-2.5 py-1 font-mono text-[11px] font-extrabold tracking-wider">
                STEP {item.step}
              </span>
              <div className="min-w-0 flex-1 break-keep">
                <h4 className="text-sm font-extrabold text-white">
                  {item.title}
                </h4>
                <p className="mt-1 text-xs leading-5 text-zinc-300 break-keep">
                  {item.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 승패 및 무승부 판정 기준 */}
      <div className="rounded-2xl border border-red-500/20 bg-black/45 p-4 break-keep">
        <h3 className="text-sm font-bold text-white">
          {isEn ? "Win, Bust & Tie-Break Rules" : "승패 & 동점 판정 규칙"}
        </h3>
        {isEn ? (
          <ul className="mt-2.5 space-y-1.5 text-xs leading-5 text-zinc-300">
            <li>
              • <strong className="text-red-400">Bust (Over Limit)</strong>: Any
              player whose total exceeds the Limit Number automatically loses
              the showdown.
            </li>
            <li>
              • <strong className="text-white">Winning Priority</strong>: Among
              non-bust players,{" "}
              <strong>1) Highest card sum → 2) Most cards held</strong> wins.
            </li>
            <li>
              • <strong className="text-amber-300">Ties & Remainder Chips</strong>
              : On an exact tie or if everyone busts, the pot is split evenly
              and any odd chips go{" "}
              <strong>clockwise starting closest to the 1st player</strong>.
            </li>
            <li>
              • <strong className="text-red-300">Fold Victory</strong>: If all
              other players fold, the sole remaining player wins the pot
              immediately without revealing hidden cards (optional reveal
              available).
            </li>
          </ul>
        ) : (
          <ul className="mt-2.5 space-y-1.5 text-xs leading-5 text-zinc-300">
            <li>
              • <strong className="text-red-400">버스트(한계 초과)</strong>: 카드
              합이 한계 숫자를 초과한 플레이어는 해당 라운드 최하위가 됩니다.
            </li>
            <li>
              • <strong className="text-white">승리 우선순위</strong>: 한계 숫자
              이하인 플레이어 중{" "}
              <strong>1) 카드 합이 높은 순 → 2) 보유 카드 장수가 많은 순</strong>
              으로 승리합니다.
            </li>
            <li>
              • <strong className="text-amber-300">무승부 & 나머지 칩</strong>:
              카드 합과 카드 수가 모두 같거나 전원 한계 숫자를 초과하면 무승부로
              칩을 균등 분배하며, 나누고 남은 칩은{" "}
              <strong>선 플레이어에 가까운 사람부터</strong> 1개씩 가져갑니다.
            </li>
            <li>
              • <strong className="text-red-300">전원 포기 승리</strong>: 베팅
              도중 1명만 남고 모두 포기하면 남은 플레이어가 즉시 팟을 전부
              획득하며, 원할 경우 패를 공개할 수 있습니다.
            </li>
          </ul>
        )}
      </div>
    </div>
  );
}
