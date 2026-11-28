"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { LanguageToggle } from "@/components/LanguageToggle";
import { LimitDice } from "@/components/game/LimitDice";
import { PlayingCard } from "@/components/game/PlayingCard";
import { ReactionBar, ReactionBubble } from "@/components/game/ReactionUI";
import {
  DealerAvatar,
  DevilsChipIcon,
  PlayerAvatar,
} from "@/components/game/TableAvatars";
import {
  TURN_TIMEOUT_SECONDS,
  getAlivePlayerIds,
  getCardSum,
  getMaxPhaseBet,
  getPlayerCards,
} from "@/lib/game-engine";
import { localizeGameLog, useLocale, type Locale } from "@/lib/i18n";
import type {
  GameAction,
  GamePhase,
  PlayerState,
  ReactionKey,
  RoomState,
} from "@/types/game";

interface GameTableProps {
  room: RoomState;
  myPlayerId: string;
  busy: boolean;
  onAction: (action: GameAction) => void;
  onSilentAction: (action: GameAction) => void;
  onAutoNextRound: (expectedRound: number) => void;
  onSendReaction: (key: ReactionKey) => void;
  onLeaveRoom: () => void;
  onOpenRules: () => void;
}

interface OrderedSeatEntry {
  seatNumber: number;
  roundOrder: number | null;
  player: PlayerState;
}

const PHASE_STEPS: Record<
  Locale,
  ReadonlyArray<{ key: GamePhase; label: string }>
> = {
  ko: [
    { key: "REVEAL_SELECT", label: "1장 공개" },
    { key: "BETTING_1", label: "1차 베팅" },
    { key: "HIT_STAY", label: "Hit / Stay" },
    { key: "BETTING_2", label: "2차 베팅" },
    { key: "ROUND_RESULT", label: "쇼다운" },
  ],
  en: [
    { key: "REVEAL_SELECT", label: "Reveal 1" },
    { key: "BETTING_1", label: "Betting 1" },
    { key: "HIT_STAY", label: "Hit / Stay" },
    { key: "BETTING_2", label: "Betting 2" },
    { key: "ROUND_RESULT", label: "Showdown" },
  ],
};

/**
 * 와이드 데스크톱 말굽형(반달) 홀덤바 테이블 좌석 좌표 (최대 5인: 나 + 상대 1~4명)
 * - 상단 중앙(12시): 딜러 + 쌍둥이 전광판 (한계 숫자 / 베팅 칩)
 * - 하단 중앙(6시): 나 (별도 3단 가로 콕핏 도크)
 * - 반원 바깥쪽 호: 상대 1~4명 시계 방향 대칭 배치
 */
const ARC_SLOT_CLASSES: Record<number, string[]> = {
  1: ["left-6 top-1/2 -translate-y-1/2"],
  2: ["left-5 top-1/2 -translate-y-1/2", "right-5 top-1/2 -translate-y-1/2"],
  3: [
    "left-5 bottom-4",
    "left-5 top-4",
    "right-5 top-1/2 -translate-y-1/2",
  ],
  4: ["left-5 bottom-4", "left-5 top-4", "right-5 top-4", "right-5 bottom-4"],
};

function getPhaseLabel(
  phase: GamePhase,
  isFoldWin: boolean,
  isEn: boolean
): string {
  if (isEn) {
    switch (phase) {
      case "REVEAL_SELECT":
        return "Choose 1 Card to Reveal";
      case "BETTING_1":
        return "1st Betting Round";
      case "HIT_STAY":
        return "Extra Cards (Hit / Stay)";
      case "BETTING_2":
        return "2nd Betting Round";
      case "ROUND_RESULT":
        return isFoldWin ? "Fold Victory" : "Showdown Result";
      case "GAME_OVER":
        return "Final Champion Decided";
      default:
        return "Lobby";
    }
  }

  switch (phase) {
    case "REVEAL_SELECT":
      return "공개할 카드 1장 선택";
    case "BETTING_1":
      return "1차 베팅 진행 중";
    case "HIT_STAY":
      return "추가 카드 (Hit / Stay)";
    case "BETTING_2":
      return "2차 베팅 진행 중";
    case "ROUND_RESULT":
      return isFoldWin ? "전원 포기 승리" : "쇼다운 결과";
    case "GAME_OVER":
      return "최종 우승자 확정";
    default:
      return "대기실";
  }
}

function getWinReasonText(reason: string, isEn: boolean): string {
  if (isEn) {
    switch (reason) {
      case "FOLD_WIN":
        return "Won by All Others Folding";
      case "SHOWDOWN_WIN":
        return "Showdown Highest Hand Win";
      case "TIE_DRAW":
        return "Tie Draw (Pot Split)";
      case "ALL_BUST_DRAW":
        return "All Players Busted (Pot Split)";
      default:
        return "Round Ended";
    }
  }

  switch (reason) {
    case "FOLD_WIN":
      return "다른 참여자 전원 포기 승리";
    case "SHOWDOWN_WIN":
      return "쇼다운 최고 점수 승리";
    case "TIE_DRAW":
      return "동점 무승부 (균등 분배)";
    case "ALL_BUST_DRAW":
      return "전원 한계 초과 무승부 (균등 분배)";
    default:
      return "라운드 종료";
  }
}

const DESKTOP_HOVER_QUERY = "(min-width: 1024px) and (hover: hover)";

function subscribeDesktopHover(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia(DESKTOP_HOVER_QUERY);
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getDesktopHoverSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia(DESKTOP_HOVER_QUERY).matches;
}

function TurnTimerBadge({
  turnStartedAt,
  isEn,
  compact = false,
}: {
  turnStartedAt: number;
  isEn: boolean;
  compact?: boolean;
}) {
  const [secondsLeft, setSecondsLeft] = useState(() => {
    const elapsedMs = Math.max(0, Date.now() - turnStartedAt);
    return Math.max(
      0,
      Math.min(
        TURN_TIMEOUT_SECONDS,
        Math.ceil((TURN_TIMEOUT_SECONDS * 1000 - elapsedMs) / 1000)
      )
    );
  });

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      const elapsedMs = Math.max(0, Date.now() - turnStartedAt);
      const next = Math.max(
        0,
        Math.min(
          TURN_TIMEOUT_SECONDS,
          Math.ceil((TURN_TIMEOUT_SECONDS * 1000 - elapsedMs) / 1000)
        )
      );
      setSecondsLeft(next);
    }, 500);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [turnStartedAt]);

  const isUrgent = secondsLeft <= 10;

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border font-mono font-extrabold tabular-nums transition ${
        compact ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-0.5 text-xs"
      } ${
        isUrgent
          ? "animate-pulse border-red-400 bg-red-600/35 text-red-100 shadow-[0_0_12px_rgba(239,68,68,0.45)]"
          : "border-white/15 bg-black/65 text-zinc-200"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          isUrgent ? "bg-red-300" : "bg-amber-400"
        }`}
      />
      {isEn ? `${secondsLeft}s` : `${secondsLeft}초`}
    </span>
  );
}

function RoundAutoAdvanceBadge({
  totalSeconds,
  isFinalRound,
  isEn,
}: {
  totalSeconds: number;
  isFinalRound: boolean;
  isEn: boolean;
}) {
  const [secondsLeft, setSecondsLeft] = useState(totalSeconds);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, []);

  return (
    <div className="flex flex-col items-end gap-1">
      <span className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/45 bg-red-600/20 px-3 py-1.5 text-xs font-extrabold text-red-200">
        <span className="h-2 w-2 animate-pulse rounded-full bg-red-400" />
        {secondsLeft > 0
          ? isFinalRound
            ? isEn
              ? `Final result in ${secondsLeft}s`
              : `${secondsLeft}초 후 최종 결과 발표`
            : isEn
              ? `Next round in ${secondsLeft}s`
              : `${secondsLeft}초 후 다음 라운드 시작`
          : isFinalRound
            ? isEn
              ? "Loading final result..."
              : "최종 결과로 이동 중..."
            : isEn
              ? "Starting next round..."
              : "다음 라운드 시작 중..."}
      </span>
    </div>
  );
}

export function GameTable({
  room,
  myPlayerId,
  busy,
  onAction,
  onSilentAction,
  onAutoNextRound,
  onSendReaction,
  onLeaveRoom,
  onOpenRules,
}: GameTableProps) {
  const { locale, isEn } = useLocale();
  const [pendingRevealIdx, setPendingRevealIdx] = useState<number | null>(null);
  const [raiseInput, setRaiseInput] = useState<number | null>(null);
  const [peekingHand, setPeekingHand] = useState(false);
  const isDesktopHover = useSyncExternalStore(
    subscribeDesktopHover,
    getDesktopHoverSnapshot,
    () => false
  );

  const isHost = room.hostId === myPlayerId;
  const autoNextRef = useRef(onAutoNextRound);
  const silentActionRef = useRef(onSilentAction);
  const offlineSinceRef = useRef<Record<string, number>>({});

  useEffect(() => {
    autoNextRef.current = onAutoNextRound;
  }, [onAutoNextRound]);

  useEffect(() => {
    silentActionRef.current = onSilentAction;
  }, [onSilentAction]);

  // 현재 접속 중인 플레이어 중 자동 처리를 우선 실행할 리더 판별
  const isOnlineLeader = useMemo(() => {
    const hostPlayer = room.players[room.hostId];
    if (hostPlayer?.connected) {
      return isHost;
    }
    const firstConnected = room.seatOrder.find(
      (id) => room.players[id]?.connected
    );
    return firstConnected === myPlayerId;
  }, [isHost, myPlayerId, room.hostId, room.players, room.seatOrder]);

  const resultAdvanceSeconds = room.config.resultAdvanceSeconds;

  // 라운드 종료 후 설정된 시간(3~15초) 뒤 자동 전환 (0이면 방장 수동 진행)
  useEffect(() => {
    if (room.phase !== "ROUND_RESULT" || resultAdvanceSeconds <= 0) return;
    // 리더는 설정된 초 후 실행, 이탈 대비 다른 클라이언트는 1.5초 후 폴백 실행
    const delayMs =
      resultAdvanceSeconds * 1000 + (isOnlineLeader ? 0 : 1500);
    const targetRound = room.round;
    const timerId = window.setTimeout(() => {
      autoNextRef.current(targetRound);
    }, delayMs);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [room.phase, room.round, isOnlineLeader, resultAdvanceSeconds]);

  // 인게임 중 오프라인 플레이어가 현재 진행을 막고 있으면 10초 유예 후 자동 진행
  const blockingOfflinePlayerId = useMemo(() => {
    if (room.phase === "REVEAL_SELECT") {
      const target = room.seatOrder.find((id) => {
        const p = room.players[id];
        return (
          p &&
          !p.eliminated &&
          !p.connected &&
          p.selectedRevealIndex === null &&
          id !== myPlayerId
        );
      });
      return target ?? null;
    }
    if (
      room.phase === "BETTING_1" ||
      room.phase === "BETTING_2" ||
      room.phase === "HIT_STAY"
    ) {
      if (
        room.turnPlayerId &&
        room.turnPlayerId !== myPlayerId &&
        room.players[room.turnPlayerId] &&
        !room.players[room.turnPlayerId].connected &&
        !room.players[room.turnPlayerId].eliminated
      ) {
        return room.turnPlayerId;
      }
    }
    return null;
  }, [myPlayerId, room.phase, room.players, room.seatOrder, room.turnPlayerId]);

  useEffect(() => {
    if (!blockingOfflinePlayerId) return;
    const delayMs = isOnlineLeader ? 10000 : 11500;
    const targetId = blockingOfflinePlayerId;
    const timerId = window.setTimeout(() => {
      silentActionRef.current({
        type: "AUTO_ACT_DISCONNECTED",
        targetPlayerId: targetId,
      });
    }, delayMs);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [blockingOfflinePlayerId, room.phase, room.round, isOnlineLeader]);

  // 인게임 중 30초 이상 미복귀 플레이어 자동 기권 탈락 처리
  const offlineActiveSignature = useMemo(() => {
    if (room.phase === "LOBBY" || room.phase === "GAME_OVER") return "";
    return room.seatOrder
      .filter((id) => {
        const p = room.players[id];
        return p && !p.eliminated && !p.connected && id !== myPlayerId;
      })
      .join(",");
  }, [myPlayerId, room.phase, room.players, room.seatOrder]);

  useEffect(() => {
    const activeIds = offlineActiveSignature
      ? offlineActiveSignature.split(",")
      : [];
    const activeSet = new Set(activeIds);
    const now = Date.now();

    // 재접속하거나 탈락한 플레이어 타임스탬프 정리
    for (const id of Object.keys(offlineSinceRef.current)) {
      if (!activeSet.has(id)) {
        delete offlineSinceRef.current[id];
      }
    }

    if (activeIds.length === 0) return;

    let earliestId = activeIds[0];
    let earliestSince = Infinity;
    for (const id of activeIds) {
      if (!offlineSinceRef.current[id]) {
        offlineSinceRef.current[id] = now;
      }
      if (offlineSinceRef.current[id] < earliestSince) {
        earliestSince = offlineSinceRef.current[id];
        earliestId = id;
      }
    }

    const elapsed = now - earliestSince;
    const baseRemaining = Math.max(0, 30000 - elapsed);
    const delayMs = baseRemaining + (isOnlineLeader ? 0 : 2000);

    const timerId = window.setTimeout(() => {
      silentActionRef.current({
        type: "FORFEIT_DISCONNECTED",
        targetPlayerId: earliestId,
      });
    }, delayMs);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [offlineActiveSignature, isOnlineLeader]);

  const isTimedTurnPhase =
    room.phase === "REVEAL_SELECT" ||
    room.phase === "BETTING_1" ||
    room.phase === "HIT_STAY" ||
    room.phase === "BETTING_2";

  // 턴당 60초 제한 시간 만료 시 자동 처리
  useEffect(() => {
    if (!isTimedTurnPhase || room.turnStartedAt === null) return;
    const expectedTurnStartedAt = room.turnStartedAt;
    const elapsedMs = Math.max(0, Date.now() - expectedTurnStartedAt);
    const remainingMs = Math.max(0, TURN_TIMEOUT_SECONDS * 1000 - elapsedMs);
    const isPrimaryTrigger =
      room.turnPlayerId === myPlayerId || isOnlineLeader;
    const delayMs = remainingMs + (isPrimaryTrigger ? 0 : 1500);

    const timerId = window.setTimeout(() => {
      silentActionRef.current({
        type: "TURN_TIMEOUT",
        expectedTurnStartedAt,
      });
    }, delayMs);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [
    isTimedTurnPhase,
    room.turnStartedAt,
    room.turnPlayerId,
    myPlayerId,
    isOnlineLeader,
  ]);

  const me = room.players[myPlayerId] ?? null;
  const firstPlayerId = room.seatOrder[room.firstPlayerSeatIndex] ?? null;
  const isMyTurn = room.turnPlayerId === myPlayerId;
  const maxPhaseBet = useMemo(() => getMaxPhaseBet(room), [room]);
  const aliveIds = useMemo(() => getAlivePlayerIds(room), [room]);
  const phaseSteps = PHASE_STEPS[locale];

  const roundTurnOrder = useMemo<OrderedSeatEntry[]>(() => {
    const total = room.seatOrder.length;
    if (total === 0) return [];

    const ordered: OrderedSeatEntry[] = [];
    let aliveRank = 0;

    for (let offset = 0; offset < total; offset += 1) {
      const seatIdx = (room.firstPlayerSeatIndex + offset) % total;
      const id = room.seatOrder[seatIdx];
      const player = room.players[id];
      if (!player) continue;

      const isAlive = !player.eliminated;
      if (isAlive) aliveRank += 1;

      ordered.push({
        seatNumber: seatIdx + 1,
        roundOrder: isAlive ? aliveRank : null,
        player,
      });
    }

    return ordered;
  }, [room.firstPlayerSeatIndex, room.players, room.seatOrder]);

  const clockwiseOpponents = useMemo<OrderedSeatEntry[]>(() => {
    const total = room.seatOrder.length;
    if (total === 0) return [];

    const entryById = new Map<string, OrderedSeatEntry>();
    for (const entry of roundTurnOrder) {
      entryById.set(entry.player.id, entry);
    }

    const mySeatIdx = room.seatOrder.indexOf(myPlayerId);
    const startIdx = mySeatIdx >= 0 ? mySeatIdx : room.firstPlayerSeatIndex;
    const result: OrderedSeatEntry[] = [];

    for (let offset = 1; offset < total; offset += 1) {
      const idx = (startIdx + offset) % total;
      const id = room.seatOrder[idx];
      if (id === myPlayerId) continue;
      const entry = entryById.get(id);
      if (entry) result.push(entry);
    }

    return result;
  }, [myPlayerId, room.firstPlayerSeatIndex, room.seatOrder, roundTurnOrder]);

  const mySeat = roundTurnOrder.find((entry) => entry.player.id === myPlayerId);

  const nextRoundFirstPlayerName = useMemo(() => {
    if (aliveIds.length <= 1 || room.seatOrder.length === 0) return null;
    for (let offset = 1; offset <= room.seatOrder.length; offset += 1) {
      const idx = (room.firstPlayerSeatIndex + offset) % room.seatOrder.length;
      const candidate = room.players[room.seatOrder[idx]];
      if (candidate && !candidate.eliminated) {
        return candidate.name;
      }
    }
    return null;
  }, [aliveIds.length, room.firstPlayerSeatIndex, room.players, room.seatOrder]);

  const myCards = me ? getPlayerCards(me) : [];
  const mySum = getCardSum(myCards);
  const myRevealedInitial = me
    ? me.initialHand.find((c) => c.id === me.revealedCardId)
    : undefined;
  const myPublicCards = me
    ? [...(myRevealedInitial ? [myRevealedInitial] : []), ...me.extraCards]
    : [];
  const myPublicSum = getCardSum(myPublicCards);
  const myIsBust = room.limitNumber !== null && mySum > room.limitNumber;

  const isBettingPhase =
    room.phase === "BETTING_1" || room.phase === "BETTING_2";
  const toCall = me ? Math.max(0, room.currentBet - me.phaseBet) : 0;
  const minRaiseTo = room.currentBet + 1;
  const canRaise = isBettingPhase && isMyTurn && minRaiseTo <= maxPhaseBet;
  const effectiveRaiseTo = canRaise
    ? Math.max(minRaiseTo, Math.min(maxPhaseBet, raiseInput ?? minRaiseTo))
    : minRaiseTo;
  const raiseCost = me ? Math.max(0, effectiveRaiseTo - me.phaseBet) : 0;

  const turnPlayerName = room.turnPlayerId
    ? room.players[room.turnPlayerId]?.name
    : null;
  const isTurnPlayerOffline = Boolean(
    room.turnPlayerId &&
      room.players[room.turnPlayerId] &&
      !room.players[room.turnPlayerId].connected &&
      !room.players[room.turnPlayerId].eliminated
  );

  const isShowdown =
    room.phase === "ROUND_RESULT" || room.phase === "GAME_OVER";
  const isFoldWin = room.roundSummary?.winReason === "FOLD_WIN";
  const isFoldWinnerRevealed = Boolean(
    isFoldWin && room.roundSummary?.foldWinnerRevealed
  );
  const amIFoldWinner = Boolean(
    room.phase === "ROUND_RESULT" &&
      isFoldWin &&
      room.roundSummary?.winnerIds.includes(myPlayerId)
  );
  const shouldRevealShowdownCards = isShowdown && !isFoldWin;
  const isMyHandPubliclyRevealed =
    shouldRevealShowdownCards ||
    (isFoldWinnerRevealed &&
      Boolean(room.roundSummary?.winnerIds.includes(myPlayerId)));
  const hoverPeekEnabled = isDesktopHover && !isMyHandPubliclyRevealed;
  const isPeekingMySecret = !hoverPeekEnabled || peekingHand;

  const currentPhaseIndex = phaseSteps.findIndex(
    (step) => step.key === room.phase
  );

  const nextAnteIncreaseRound =
    Math.floor(
      (Math.max(1, room.round) - 1) / room.config.anteIncreaseInterval + 1
    ) *
      room.config.anteIncreaseInterval +
    1;

  const arcSlots =
    ARC_SLOT_CLASSES[Math.min(4, Math.max(1, clockwiseOpponents.length))] ??
    ARC_SLOT_CLASSES[4];

  const renderOpponentSeatPod = (
    entry: OrderedSeatEntry,
    isArcDesktop: boolean
  ) => {
    const { seatNumber, roundOrder, player } = entry;
    const isTurn = room.turnPlayerId === player.id;
    const isFirst = firstPlayerId === player.id;
    const showAllCards =
      (shouldRevealShowdownCards ||
        (isFoldWinnerRevealed &&
          Boolean(room.roundSummary?.winnerIds.includes(player.id)))) &&
      !player.folded &&
      !player.eliminated;

    const revealedInitial = player.initialHand.find(
      (c) => c.id === player.revealedCardId
    );
    const visibleCards = showAllCards
      ? getPlayerCards(player)
      : [
          ...(revealedInitial ? [revealedInitial] : []),
          ...player.extraCards,
        ];
    const visibleSum = getCardSum(visibleCards);

    const statusBadge = player.eliminated
      ? { text: isEn ? "OUT" : "탈락", cls: "bg-red-950 text-red-400" }
      : player.folded
        ? { text: isEn ? "FOLD" : "포기", cls: "bg-zinc-800 text-zinc-400" }
        : room.phase === "REVEAL_SELECT"
          ? player.selectedRevealIndex !== null
            ? { text: isEn ? "READY" : "완료", cls: "bg-white/15 text-white" }
            : {
                text: isEn ? "PICKING" : "선택중",
                cls: "bg-red-600/30 text-red-200",
              }
          : player.stayed && room.phase === "HIT_STAY"
            ? { text: "STAY", cls: "bg-white/15 text-zinc-100" }
            : null;

    return (
      <div
        className={`relative rounded-2xl border backdrop-blur-md transition ${
          isArcDesktop ? "w-[258px] px-2.5 py-2" : "w-full p-3"
        } ${
          player.eliminated
            ? "border-white/5 bg-black/70 opacity-50"
            : isTurn
              ? "border-red-500 bg-red-950/80 shadow-[0_0_24px_rgba(220,38,38,0.45)]"
              : player.folded
                ? "border-white/10 bg-black/65 opacity-65"
                : "border-white/15 bg-zinc-950/85 shadow-xl"
        }`}
      >
        {/* 이모지 말풍선 (상대 좌석 위) */}
        <ReactionBubble reaction={room.reactions[player.id]} />

        {/* 빨간 원형 '선' 마커 */}
        {isFirst && !player.eliminated && (
          <span
            className="absolute -top-2.5 -right-2.5 flex h-7 w-7 items-center justify-center rounded-full border-2 border-red-200/80 bg-gradient-to-br from-red-500 to-red-700 text-[10px] font-black text-white shadow-[0_4px_12px_rgba(220,38,38,0.65)]"
            title={isEn ? "1st Player this round" : "이번 라운드 선 플레이어"}
          >
            {isEn ? "1st" : "선"}
          </span>
        )}

        {/* 상단: 아바타 + 닉네임/칩/공개합 */}
        <div className="flex items-center gap-2">
          <div className="relative shrink-0">
            <PlayerAvatar
              seatNumber={seatNumber}
              isTurn={isTurn}
              eliminated={player.eliminated}
              folded={player.folded}
              className={isArcDesktop ? "h-9 w-9" : "h-10 w-10"}
            />
            {roundOrder !== null && !player.eliminated && (
              <span className="absolute -bottom-1 -left-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-zinc-900 px-1 font-mono text-[9px] font-extrabold text-zinc-200 ring-1 ring-white/20">
                {roundOrder}
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              {isTurn && (
                <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-red-400" />
              )}
              <span className="truncate text-xs font-extrabold text-white sm:text-sm">
                {player.name}
              </span>
              {!player.eliminated && !player.connected && (
                <span className="shrink-0 rounded-full border border-amber-400/40 bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-200">
                  {isEn ? "Offline" : "연결 끊김"}
                </span>
              )}
              {statusBadge && (
                <span
                  className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold ${statusBadge.cls}`}
                >
                  {statusBadge.text}
                </span>
              )}
            </div>

            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-zinc-300">
              <span className="font-mono font-bold text-amber-300">
                {isEn ? `${player.chips}c` : `${player.chips}칩`}
              </span>
              {isBettingPhase && !player.folded && !player.eliminated && (
                <span className="text-red-300">
                  {isEn ? `Bet ${player.phaseBet}` : `베팅 ${player.phaseBet}`}
                </span>
              )}
              {!player.eliminated && visibleCards.length > 0 && (
                <span className="text-zinc-400">
                  {showAllCards
                    ? isEn
                      ? "Sum"
                      : "합"
                    : isEn
                      ? "Open"
                      : "공개"}{" "}
                  <strong className="text-white">{visibleSum}</strong>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* 카드 영역 */}
        {!player.eliminated && (
          <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1 rounded-xl border border-white/5 bg-black/40 px-1.5 py-1.5">
            {player.initialHand.map((card) => {
              const isRevealed =
                showAllCards || card.id === player.revealedCardId;
              return (
                <PlayingCard
                  key={card.id}
                  card={card}
                  faceDown={!isRevealed}
                  badge={
                    !showAllCards && card.id === player.revealedCardId
                      ? isEn
                        ? "Open"
                        : "공개"
                      : undefined
                  }
                  badgeTone="light"
                  size={isArcDesktop ? "mini" : "compact"}
                />
              );
            })}
            {player.extraCards.map((card) => (
              <PlayingCard
                key={card.id}
                card={card}
                badge={isEn ? "Hit" : "추가"}
                badgeTone="red"
                size={isArcDesktop ? "mini" : "compact"}
              />
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderRoundResultPanel = (inOverlay: boolean) => {
    if (room.phase !== "ROUND_RESULT" || !room.roundSummary) return null;
    return (
      <div
        className={`rounded-3xl border border-red-500/60 bg-gradient-to-b from-[#24070d]/95 via-zinc-950/95 to-black/95 p-4 shadow-[0_18px_50px_rgba(0,0,0,0.9)] backdrop-blur-md ${
          inOverlay ? "max-h-[360px] w-full max-w-2xl overflow-y-auto" : "w-full"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
          <div>
            <p className="text-[11px] font-bold text-red-400">
              {isEn
                ? `ROUND ${room.roundSummary.round} Result · `
                : `ROUND ${room.roundSummary.round} 결과 · `}
              {getWinReasonText(room.roundSummary.winReason, isEn)}
            </p>
            <h2 className="mt-0.5 text-lg font-extrabold text-white">
              {isEn ? "Winner: " : "승리: "}
              {room.roundSummary.winnerIds
                .map(
                  (id) =>
                    room.players[id]?.name ?? (isEn ? "Player" : "플레이어")
                )
                .join(", ")}{" "}
              <span className="text-amber-300">
                {isEn
                  ? `(Pot ${room.roundSummary.pot})`
                  : `(팟 ${room.roundSummary.pot}칩)`}
              </span>
            </h2>
            {nextRoundFirstPlayerName && (
              <p className="text-[11px] text-zinc-400">
                {isEn ? "Next 1st Player: " : "다음 라운드 선: "}
                <strong className="text-zinc-200">
                  {nextRoundFirstPlayerName}
                </strong>
              </p>
            )}
          </div>

          {resultAdvanceSeconds === 0 ? (
            isHost ? (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  onAction({ type: "NEXT_ROUND", expectedRound: room.round })
                }
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-extrabold text-white shadow hover:bg-red-500 disabled:opacity-50"
              >
                {aliveIds.length <= 1
                  ? isEn
                    ? "View Final Result"
                    : "최종 결과 보기"
                  : isEn
                    ? "Start Next Round"
                    : "다음 라운드 시작"}
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-black/55 px-3 py-1.5 text-xs font-semibold text-zinc-300">
                <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />
                {isEn
                  ? "Waiting for host..."
                  : "방장 진행 대기 중..."}
              </span>
            )
          ) : (
            <RoundAutoAdvanceBadge
              key={`auto-next-r${room.round}-${resultAdvanceSeconds}`}
              totalSeconds={resultAdvanceSeconds}
              isFinalRound={aliveIds.length <= 1}
              isEn={isEn}
            />
          )}
        </div>

        {/* 자동 진행 프로그레스 바 (수동 모드에서는 미표시) */}
        {resultAdvanceSeconds > 0 && (
          <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-white/10">
            <div
              key={`bar-r${room.round}-${resultAdvanceSeconds}`}
              style={{ animationDuration: `${resultAdvanceSeconds}s` }}
              className="animate-countdown-bar h-full w-full rounded-full bg-gradient-to-r from-red-600 to-red-400"
            />
          </div>
        )}

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {room.roundSummary.results.map((res) => {
            const playerObj = room.players[res.playerId];
            return (
              <div
                key={res.playerId}
                className={`rounded-xl border p-2.5 ${
                  res.isWinner
                    ? "border-red-500/65 bg-red-600/15"
                    : "border-white/10 bg-black/55"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-xs font-bold text-white">
                    {res.name}
                  </span>
                  <div className="flex shrink-0 items-center gap-1 text-[10px] font-bold">
                    {res.folded ? (
                      <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-zinc-400">
                        {isEn ? "Folded" : "포기"}
                      </span>
                    ) : isFoldWin && !isFoldWinnerRevealed ? (
                      <span className="rounded-full bg-white/15 px-2 py-0.5 text-zinc-200">
                        {isEn ? "Hidden Win" : "패 비공개 승리"}
                      </span>
                    ) : res.isBust ? (
                      <>
                        {isFoldWin && (
                          <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-amber-200">
                            {isEn ? "Shown" : "패 공개"}
                          </span>
                        )}
                        <span className="rounded-full bg-red-600/30 px-2 py-0.5 text-red-300">
                          {isEn ? `Bust (${res.sum})` : `버스트 (${res.sum})`}
                        </span>
                      </>
                    ) : (
                      <>
                        {isFoldWin && (
                          <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-amber-200">
                            {isEn ? "Shown" : "패 공개"}
                          </span>
                        )}
                        <span className="rounded-full bg-white/15 px-2 py-0.5 text-white">
                          {isEn
                            ? `Sum ${res.sum} · ${res.cardCount} cards`
                            : `합 ${res.sum} · ${res.cardCount}장`}
                        </span>
                      </>
                    )}
                    {res.payout > 0 && (
                      <span className="rounded-full bg-amber-400 px-2 py-0.5 text-amber-950">
                        {isEn ? `+${res.payout}` : `+${res.payout}칩`}
                      </span>
                    )}
                  </div>
                </div>
                {!res.folded && (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1">
                      {isFoldWin && playerObj ? (
                        <>
                          {playerObj.initialHand.map((c) => {
                            const isPublic = c.id === playerObj.revealedCardId;
                            const showFace = isPublic || isFoldWinnerRevealed;
                            return (
                              <PlayingCard
                                key={c.id}
                                card={c}
                                faceDown={!showFace}
                                badge={
                                  isPublic
                                    ? isEn
                                      ? "Open"
                                      : "공개"
                                    : isFoldWinnerRevealed
                                      ? isEn
                                        ? "Shown"
                                        : "오픈"
                                      : undefined
                                }
                                badgeTone={isPublic ? "light" : "red"}
                                size="mini"
                              />
                            );
                          })}
                          {playerObj.extraCards.map((c) => (
                            <PlayingCard
                              key={c.id}
                              card={c}
                              badge={isEn ? "Hit" : "추가"}
                              badgeTone="red"
                              size="mini"
                            />
                          ))}
                        </>
                      ) : (
                        res.cards.map((c) => (
                          <PlayingCard key={c.id} card={c} size="mini" />
                        ))
                      )}
                    </div>

                    {amIFoldWinner && res.playerId === myPlayerId && (
                      <div className="shrink-0">
                        {isFoldWinnerRevealed ? (
                          <span className="inline-flex items-center rounded-lg border border-amber-400/40 bg-amber-400/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-200">
                            {isEn ? "Hand Shown" : "내 패 공개됨"}
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              onAction({
                                type: "REVEAL_FOLD_WIN_HAND",
                                expectedRound: room.round,
                              })
                            }
                            className="rounded-lg bg-amber-400 px-3 py-1.5 text-[11px] font-extrabold text-amber-950 shadow hover:bg-amber-300 disabled:opacity-50"
                          >
                            {isEn ? "Show My Hand" : "내 패 공개하기"}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderGameOverPanel = () => {
    if (room.phase !== "GAME_OVER") return null;
    return (
      <div className="w-full max-w-xl rounded-3xl border border-red-500/70 bg-gradient-to-r from-red-950/95 via-black/95 to-red-950/95 p-6 text-center shadow-[0_0_50px_rgba(220,38,38,0.45)] backdrop-blur-md">
        <p className="text-xs font-bold uppercase tracking-widest text-red-400">
          DEVIL&apos;S CHAMPION
        </p>
        <h2 className="mt-2 text-3xl font-black text-white">
          {room.championId
            ? isEn
              ? `${room.players[room.championId]?.name} Wins!`
              : `${room.players[room.championId]?.name}님 최종 우승!`
            : isEn
              ? "Game Over"
              : "게임 종료"}
        </h2>
        <p className="mt-1.5 text-sm text-zinc-200">
          {isEn
            ? `Last survivor decided after ${room.round} rounds.`
            : `총 ${room.round}라운드 만에 최후의 1인이 결정되었습니다.`}
        </p>
        {isHost ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => onAction({ type: "RESET_TO_LOBBY" })}
            className="mt-4 rounded-xl bg-red-600 px-6 py-2.5 text-sm font-extrabold text-white hover:bg-red-500 disabled:opacity-50"
          >
            {isEn
              ? "Back to Lobby (New Game)"
              : "대기실로 돌아가기 (새 게임)"}
          </button>
        ) : (
          <p className="mt-3 text-xs text-zinc-300">
            {isEn
              ? "Waiting for the host to return to the lobby for a new game."
              : "방장이 대기실로 돌아가면 새 게임을 시작할 수 있습니다."}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-2 px-3 py-2 sm:px-5 sm:py-2.5">
      {/* === 1. 한 화면 고정 게임 영역 (데스크톱 100dvh 안에 완전 수납) === */}
      <div className="flex flex-col gap-2 lg:h-[calc(100dvh-20px)] lg:min-h-[640px]">
        {/* 초슬림 통합 상단 HUD + 단계 바 */}
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-red-500/20 bg-black/65 px-3.5 py-1.5 backdrop-blur-sm lg:grid lg:grid-cols-[1fr_auto_1fr] lg:items-center">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-black tracking-tight text-white">
              DEVIL&apos;S <span className="text-red-500">HITS STAY</span>
            </span>
            <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[11px] font-bold text-zinc-200">
              {room.code}
            </span>
            <span className="rounded bg-red-600/25 px-2 py-0.5 text-[11px] font-bold text-red-300">
              R{room.round}
            </span>
            <span className="hidden text-[11px] text-zinc-400 xl:inline">
              {isEn ? "Ante " : "기본 "}
              <strong className="text-zinc-200">
                {isEn ? room.ante : `${room.ante}칩`}
              </strong>
              <span className="ml-1 text-zinc-500">
                {isEn
                  ? `(${nextAnteIncreaseRound}R→${room.ante + 1})`
                  : `(${nextAnteIncreaseRound}R→${room.ante + 1}칩)`}
              </span>
            </span>
          </div>

          {/* 중앙 5단계 쉐브론(Chevron) 화살표 박스 진행 바 */}
          <div className="flex max-w-full items-center overflow-x-auto py-0.5 text-[11px] lg:justify-self-center">
            {phaseSteps.map((step, idx) => {
              const isCurrent = room.phase === step.key;
              const isPassed =
                currentPhaseIndex !== -1 && idx < currentPhaseIndex;

              const borderClass = isCurrent
                ? "bg-red-400"
                : isPassed
                  ? "bg-red-500/45"
                  : "bg-white/20";

              const fillClass = isCurrent
                ? "bg-red-600 text-white font-extrabold"
                : isPassed
                  ? "bg-red-950/90 text-red-200/85 font-semibold"
                  : "bg-zinc-950 text-zinc-400 font-semibold";

              return (
                <div
                  key={step.key}
                  className={`chevron-step shrink-0 p-[1px] transition ${
                    idx > 0 ? "-ml-1" : ""
                  } ${borderClass}`}
                >
                  <div
                    className={`chevron-step flex items-center justify-center whitespace-nowrap py-1 pr-3.5 pl-4 transition ${fillClass}`}
                  >
                    {step.label}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 lg:justify-self-end">
            <button
              type="button"
              onClick={onOpenRules}
              className="rounded-lg border border-red-500/35 bg-red-600/15 px-2.5 py-1 text-[11px] font-semibold text-red-200 hover:bg-red-600/25"
            >
              {isEn ? "Help · Deck" : "도움말 · 덱"}
            </button>
            <LanguageToggle compact />
            <button
              type="button"
              onClick={onLeaveRoom}
              className="rounded-lg border border-white/15 bg-black/50 px-2.5 py-1 text-[11px] font-semibold text-zinc-300 hover:bg-white/10"
            >
              {isEn ? "Leave" : "나가기"}
            </button>
          </div>
        </header>

        {/* === 2. 데스크톱 홀덤바 반달(말굽) 테이블 스테이지 (flex-1로 화면 높이 자동 맞춤) === */}
        <section className="relative hidden min-h-[400px] flex-1 overflow-visible rounded-[1.75rem] border border-red-500/25 bg-gradient-to-b from-zinc-950/90 via-[#120609] to-black/95 shadow-[inset_0_0_70px_rgba(0,0,0,0.85)] lg:block">
          {/* 말굽형(반달) 펠트 테이블 SVG */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[1.75rem]">
            <svg
              viewBox="0 0 1000 500"
              className="h-full w-full"
              preserveAspectRatio="xMidYMid meet"
              aria-hidden="true"
            >
              <defs>
                <radialGradient id="devilFelt" cx="50%" cy="38%" r="65%">
                  <stop offset="0%" stopColor="#661222" />
                  <stop offset="55%" stopColor="#2e070e" />
                  <stop offset="100%" stopColor="#120306" />
                </radialGradient>
                <linearGradient
                  id="leatherRail"
                  x1="0%"
                  y1="0%"
                  x2="0%"
                  y2="100%"
                >
                  <stop offset="0%" stopColor="#2a2225" />
                  <stop offset="50%" stopColor="#120e10" />
                  <stop offset="100%" stopColor="#070506" />
                </linearGradient>
                <filter
                  id="tableShadow"
                  x="-10%"
                  y="-10%"
                  width="120%"
                  height="120%"
                >
                  <feDropShadow
                    dx="0"
                    dy="12"
                    stdDeviation="16"
                    floodColor="#000000"
                    floodOpacity="0.85"
                  />
                </filter>
              </defs>

              {/* 외곽 블랙 가죽 쿠션 레일 */}
              <path
                d="M 85 95 A 415 375 0 0 0 915 95 L 680 95 A 180 155 0 0 1 320 95 Z"
                fill="url(#leatherRail)"
                stroke="#dc2626"
                strokeOpacity="0.35"
                strokeWidth="3"
                filter="url(#tableShadow)"
              />
              {/* 내부 크림슨 벨벳 펠트 */}
              <path
                d="M 114 112 A 386 346 0 0 0 886 112 L 700 112 A 200 174 0 0 1 300 112 Z"
                fill="url(#devilFelt)"
                stroke="#ef4444"
                strokeOpacity="0.32"
                strokeWidth="2"
              />
              {/* 내측 장식 아크 */}
              <path
                d="M 148 128 A 352 312 0 0 0 852 128"
                fill="none"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="1.5"
                strokeDasharray="6 6"
              />
              <path
                d="M 275 128 A 225 198 0 0 0 725 128"
                fill="none"
                stroke="rgba(239,68,68,0.28)"
                strokeWidth="1.5"
              />
            </svg>
          </div>

          {/* 상단 중앙(12시 딜러 베이): [한계 숫자 전광판] + [DEALER] + [베팅 칩 전광판] */}
          <div className="pointer-events-none absolute top-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-3">
            {/* 왼쪽 전광판: 한계 숫자 + 8면 주사위 */}
            <div className="flex w-36 flex-col items-center rounded-2xl border border-red-500/45 bg-gradient-to-b from-zinc-900/95 via-zinc-950 to-black px-3 py-2 text-center shadow-xl">
              <p className="text-[10px] font-bold tracking-wider text-zinc-200">
                <span className="mr-1 text-red-500">✦</span>
                {isEn ? "LIMIT" : "한계 숫자"}
                <span className="ml-1 text-red-500">✦</span>
              </p>
              <div className="mt-1">
                <LimitDice
                  key={`d8-desktop-r${room.round}-${room.limitNumber}`}
                  targetNumber={room.limitNumber}
                  min={room.config.limitMin}
                  max={room.config.limitMax}
                  size="sm"
                />
              </div>
              <p className="mt-0.5 text-[9px] text-zinc-400">
                {isEn ? "5–12 d8 Die" : "5~12 8면 주사위"}
              </p>
            </div>

            {/* 중앙 딜러 */}
            <div className="flex flex-col items-center">
              <DealerAvatar className="h-16 w-16 drop-shadow-[0_6px_16px_rgba(0,0,0,0.9)]" />
              <span className="mt-0.5 rounded-full border border-red-500/40 bg-black/85 px-2.5 py-0.5 text-[9px] font-bold tracking-widest text-red-300">
                DEALER
              </span>
            </div>

            {/* 오른쪽 전광판: 베팅 칩 (D × POT) */}
            <div className="flex w-36 flex-col items-center rounded-2xl border border-red-500/35 bg-gradient-to-b from-zinc-900/95 via-zinc-950 to-black px-3 py-2 text-center shadow-xl">
              <p className="text-[10px] font-bold tracking-wider text-zinc-200">
                <span className="mr-1 text-red-500">✦</span>
                {isEn ? "POT CHIPS" : "베팅 칩"}
                <span className="ml-1 text-red-500">✦</span>
              </p>
              <div className="my-1.5 flex items-center justify-center gap-1.5">
                <DevilsChipIcon className="h-8 w-8 drop-shadow-[0_4px_10px_rgba(220,38,38,0.45)]" />
                <span className="text-sm font-bold text-zinc-400">×</span>
                <span className="font-mono text-2xl font-black text-amber-300">
                  {room.pot}
                </span>
              </div>
              <p className="text-[9px] text-zinc-400">
                {isEn ? "Bet " : "기준 "}
                <strong className="text-white">{room.currentBet}</strong> ·{" "}
                {isEn ? `Ante ${room.ante}` : `기본 ${room.ante}`}
              </p>
            </div>
          </div>

          {/* 펠트 중앙: 덱 스택 + 턴 안내 + 진행 순서 스트립 */}
          <div className="pointer-events-none absolute top-[56%] left-1/2 z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2">
            <div className="flex items-center gap-3 rounded-2xl border border-red-500/25 bg-black/70 px-4 py-2 shadow-2xl backdrop-blur-md">
              <div className="relative flex h-11 w-8 items-center justify-center rounded-md border border-red-500/50 bg-gradient-to-br from-red-950 via-zinc-950 to-black shadow">
                <div className="absolute -right-0.5 -bottom-0.5 -z-10 h-full w-full rounded-md border border-red-500/25 bg-black/85" />
                <span className="font-mono text-xs font-black text-red-300">
                  {room.deck.length}
                </span>
              </div>
              <div className="text-left">
                <div className="flex items-center gap-2">
                  <p className="text-xs font-extrabold text-white">
                    {getPhaseLabel(room.phase, isFoldWin, isEn)}
                  </p>
                  {isTimedTurnPhase && room.turnStartedAt !== null && (
                    <TurnTimerBadge
                      key={`desk-turn-${room.turnStartedAt}`}
                      turnStartedAt={room.turnStartedAt}
                      isEn={isEn}
                      compact
                    />
                  )}
                </div>
                <p className="text-[11px] text-zinc-300">
                  {room.phase === "REVEAL_SELECT"
                    ? blockingOfflinePlayerId
                      ? isEn
                        ? "Offline player — auto-picking in 10s"
                        : "연결 끊김 감지 · 10초 후 자동 선택"
                      : isEn
                        ? "All players selecting 1 card"
                        : "모든 플레이어 1장 선택 중"
                    : turnPlayerName
                      ? isMyTurn
                        ? isEn
                          ? "It's your turn!"
                          : "지금 내 차례입니다!"
                        : isTurnPlayerOffline
                          ? isEn
                            ? `${turnPlayerName} offline (auto-act in 10s)`
                            : `${turnPlayerName}님 연결 끊김 (10초 후 자동 진행)`
                          : isEn
                            ? `${turnPlayerName}'s turn`
                            : `${turnPlayerName}님의 차례`
                      : isEn
                        ? `${room.deck.length} extra cards left`
                        : `남은 추가 카드 ${room.deck.length}장`}
                </p>
              </div>
            </div>

            {/* 컴팩트 라운드 진행 순서 */}
            <div className="flex max-w-[440px] flex-wrap items-center justify-center gap-1 rounded-full border border-white/10 bg-black/55 px-3 py-1 text-[10px]">
              {roundTurnOrder.map(({ roundOrder, player }, idx) => {
                const isFirst = firstPlayerId === player.id;
                const isCurrentTurn = room.turnPlayerId === player.id;
                const isMe = player.id === myPlayerId;
                return (
                  <span
                    key={player.id}
                    className="inline-flex items-center gap-1"
                  >
                    <span
                      className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-semibold ${
                        player.eliminated
                          ? "text-zinc-600 line-through"
                          : isCurrentTurn
                            ? "bg-red-600 text-white"
                            : isMe
                              ? "bg-white/15 text-white"
                              : "text-zinc-300"
                      }`}
                    >
                      <span className="font-mono opacity-75">
                        {roundOrder ?? "-"}.
                      </span>
                      {player.name}
                      {isFirst && (
                        <span className="ml-0.5 rounded-full bg-red-500 px-1 text-[8px] font-black text-white">
                          {isEn ? "1st" : "선"}
                        </span>
                      )}
                    </span>
                    {idx < roundTurnOrder.length - 1 && (
                      <span className="text-red-500/50">→</span>
                    )}
                  </span>
                );
              })}
            </div>
          </div>

          {/* 상대 플레이어 반원 아크 좌석 */}
          {clockwiseOpponents.map((entry, idx) => (
            <div
              key={entry.player.id}
              className={`absolute z-10 ${arcSlots[idx] ?? arcSlots[arcSlots.length - 1]}`}
            >
              {renderOpponentSeatPod(entry, true)}
            </div>
          ))}

          {/* 쇼다운 / 최종 우승 중앙 오버레이 (스크롤 없이 즉시 확인) */}
          {(room.phase === "ROUND_RESULT" || room.phase === "GAME_OVER") && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]">
              {room.phase === "GAME_OVER"
                ? renderGameOverPanel()
                : renderRoundResultPanel(true)}
            </div>
          )}
        </section>

        {/* === 2-B. 모바일 / 태블릿 컴팩트 뷰 === */}
        <section className="space-y-2.5 lg:hidden">
          {/* 모바일 쌍둥이 전광판 */}
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col items-center rounded-2xl border border-red-500/40 bg-gradient-to-b from-zinc-900 to-black px-3 py-2 text-center">
              <p className="text-[11px] font-bold text-zinc-200">
                <span className="mr-1 text-red-500">✦</span>
                {isEn ? "LIMIT" : "한계 숫자"}
                <span className="ml-1 text-red-500">✦</span>
              </p>
              <div className="mt-1">
                <LimitDice
                  key={`d8-mobile-r${room.round}-${room.limitNumber}`}
                  targetNumber={room.limitNumber}
                  min={room.config.limitMin}
                  max={room.config.limitMax}
                  size="sm"
                />
              </div>
            </div>
            <div className="flex flex-col items-center justify-center rounded-2xl border border-red-500/30 bg-gradient-to-b from-zinc-900 to-black px-3 py-2 text-center">
              <p className="text-[11px] font-bold text-zinc-200">
                <span className="mr-1 text-red-500">✦</span>
                {isEn ? "POT CHIPS" : "베팅 칩"}
                <span className="ml-1 text-red-500">✦</span>
              </p>
              <div className="mt-1 flex items-center gap-1.5">
                <DevilsChipIcon className="h-8 w-8" />
                <span className="text-sm text-zinc-400">×</span>
                <span className="font-mono text-2xl font-black text-amber-300">
                  {room.pot}
                </span>
              </div>
              <p className="mt-0.5 text-[10px] text-zinc-400">
                {isEn
                  ? `Bet ${room.currentBet} · Deck ${room.deck.length}`
                  : `기준 ${room.currentBet} · 덱 ${room.deck.length}장`}
              </p>
            </div>
          </div>

          {room.phase === "GAME_OVER" && renderGameOverPanel()}
          {room.phase === "ROUND_RESULT" && renderRoundResultPanel(false)}

          <div className="space-y-2 rounded-2xl border border-red-500/20 bg-gradient-to-b from-red-950/35 via-zinc-950 to-black p-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-bold text-white">
                  {getPhaseLabel(room.phase, isFoldWin, isEn)}
                </span>
                {isTimedTurnPhase && room.turnStartedAt !== null && (
                  <TurnTimerBadge
                    key={`mob-turn-${room.turnStartedAt}`}
                    turnStartedAt={room.turnStartedAt}
                    isEn={isEn}
                    compact
                  />
                )}
              </div>
              <span className="text-zinc-300">
                {turnPlayerName
                  ? isMyTurn
                    ? isEn
                      ? "Your Turn!"
                      : "내 차례!"
                    : isTurnPlayerOffline
                      ? isEn
                        ? `${turnPlayerName} offline (10s)`
                        : `${turnPlayerName}님 끊김 (10초)`
                      : isEn
                        ? `${turnPlayerName}'s turn`
                        : `${turnPlayerName}님 차례`
                  : ""}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {clockwiseOpponents.map((entry) => (
                <div key={entry.player.id}>
                  {renderOpponentSeatPod(entry, false)}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* === 3. 하단 내 좌석 3단 가로 콕핏 (정보 | 내 패 | 액션 컨트롤) === */}
        {me && (
          <section
            className={`relative shrink-0 rounded-2xl border px-3.5 py-3 shadow-2xl transition ${
              isMyTurn ||
              (room.phase === "REVEAL_SELECT" &&
                !me.eliminated &&
                me.selectedRevealIndex === null)
                ? "border-red-500 bg-gradient-to-r from-red-950/55 via-zinc-950/95 to-black shadow-[0_0_28px_rgba(220,38,38,0.28)]"
                : "border-white/15 bg-zinc-950/90"
            }`}
          >
            {firstPlayerId === me.id && !me.eliminated && (
              <span
                className="absolute -top-3 right-4 flex h-7 w-7 items-center justify-center rounded-full border-2 border-red-200/80 bg-gradient-to-br from-red-500 to-red-700 text-[10px] font-black text-white shadow-[0_4px_12px_rgba(220,38,38,0.65)]"
                title={isEn ? "1st Player this round" : "이번 라운드 선 플레이어"}
              >
                {isEn ? "1st" : "선"}
              </span>
            )}

            <div className="grid grid-cols-1 items-center gap-3 lg:grid-cols-12">
              {/* 좌측: 내 프로필 + 보유 칩 + 합계 + 이모지 바 */}
              <div className="flex flex-col gap-2 lg:col-span-3">
                <div className="flex items-center gap-2.5">
                  <div className="relative shrink-0">
                    <ReactionBubble reaction={room.reactions[me.id]} />
                    <PlayerAvatar
                      seatNumber={mySeat?.seatNumber ?? 1}
                      isMe
                      isTurn={isMyTurn}
                      eliminated={me.eliminated}
                      folded={me.folded}
                      className="h-12 w-12"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1">
                      {mySeat?.roundOrder !== null && mySeat && (
                        <span className="rounded bg-red-600/25 px-1.5 py-0.5 text-[10px] font-extrabold text-red-300">
                          {isEn
                            ? `#${mySeat.roundOrder}`
                            : `${mySeat.roundOrder}번째`}
                        </span>
                      )}
                      <span className="truncate text-base font-black text-white">
                        {me.name}
                      </span>
                      <span className="rounded bg-white/15 px-1 py-0.5 text-[9px] font-bold text-white">
                        {isEn ? "YOU" : "나"}
                      </span>
                      {me.eliminated && (
                        <span className="rounded bg-red-950 px-1.5 py-0.5 text-[10px] font-bold text-red-300">
                          {isEn ? "OUT" : "탈락"}
                        </span>
                      )}
                      {!me.eliminated && me.folded && (
                        <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] font-bold text-zinc-300">
                          {isEn ? "FOLD" : "포기"}
                        </span>
                      )}
                      {!me.eliminated &&
                        !me.folded &&
                        me.stayed &&
                        room.phase === "HIT_STAY" && (
                          <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            STAY
                          </span>
                        )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 font-bold text-amber-300">
                        <DevilsChipIcon className="h-3.5 w-3.5" />
                        {isEn ? `${me.chips}` : `${me.chips}칩`}
                      </span>
                      {!me.eliminated && myCards.length > 0 && (
                        <span
                          className={`rounded-lg border px-2 py-0.5 font-bold transition ${
                            !isPeekingMySecret
                              ? "border-white/15 bg-black/50 text-zinc-300"
                              : myIsBust
                                ? "border-red-500/60 bg-red-600/25 text-red-200"
                                : "border-white/20 bg-white/10 text-white"
                          }`}
                        >
                          {isPeekingMySecret ? (
                            <>
                              {isEn ? "Sum" : "합"} {mySum}/{room.limitNumber}
                              {myIsBust ? (isEn ? " BUST" : " 버스트") : ""}
                            </>
                          ) : (
                            <>
                              {isEn ? "Open" : "공개"}{" "}
                              {myPublicCards.length > 0 ? myPublicSum : "-"}/
                              {room.limitNumber}
                            </>
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* 5가지 이모지 퀵 소통 바 */}
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-semibold text-zinc-500">
                    {isEn ? "React" : "표현"}
                  </span>
                  <ReactionBar onSelect={onSendReaction} compact />
                </div>
              </div>

              {/* 중앙: 내 카드 트레이 (데스크톱 웹에서는 hover 시 3장 동시 3D 플립, 모바일은 바로 앞면 표시) */}
              <div className="lg:col-span-5">
                {!me.eliminated ? (
                  <div
                    onMouseEnter={
                      hoverPeekEnabled ? () => setPeekingHand(true) : undefined
                    }
                    onMouseLeave={
                      hoverPeekEnabled ? () => setPeekingHand(false) : undefined
                    }
                    className={`relative flex flex-col items-center gap-1.5 rounded-xl border bg-gradient-to-b from-[#24060c]/60 to-black/60 px-3 py-2.5 transition ${
                      hoverPeekEnabled && peekingHand
                        ? "border-red-400/55 shadow-[0_0_20px_rgba(220,38,38,0.2)]"
                        : "border-red-500/15"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {me.initialHand.map((card, idx) => {
                        const canSelectReveal =
                          room.phase === "REVEAL_SELECT" &&
                          me.selectedRevealIndex === null;
                        const isSelectedReveal =
                          canSelectReveal && pendingRevealIdx === idx;
                        const isLockedReveal =
                          room.phase === "REVEAL_SELECT" &&
                          me.selectedRevealIndex === idx;
                        const isPubliclyRevealed =
                          isMyHandPubliclyRevealed ||
                          card.id === me.revealedCardId;

                        return (
                          <PlayingCard
                            key={card.id}
                            card={card}
                            peekOnHover={hoverPeekEnabled && !isPubliclyRevealed}
                            forcePeek={peekingHand}
                            interactive={canSelectReveal}
                            selected={isSelectedReveal || isLockedReveal}
                            badge={
                              card.id === me.revealedCardId
                                ? isEn
                                  ? "Open"
                                  : "공개됨"
                                : isLockedReveal
                                  ? isEn
                                    ? "Locked"
                                    : "예약됨"
                                  : isSelectedReveal
                                    ? isEn
                                      ? "Picked"
                                      : "선택됨"
                                    : isMyHandPubliclyRevealed
                                      ? undefined
                                      : isEn
                                        ? "Hidden"
                                        : "비공개"
                            }
                            badgeTone={
                              card.id === me.revealedCardId
                                ? "light"
                                : isLockedReveal || isSelectedReveal
                                  ? "red"
                                  : "dark"
                            }
                            onClick={() => {
                              if (canSelectReveal) {
                                setPendingRevealIdx(idx);
                              }
                            }}
                          />
                        );
                      })}

                      {me.extraCards.length > 0 && (
                        <div className="mx-0.5 hidden h-16 w-px bg-red-500/35 sm:block" />
                      )}

                      {me.extraCards.map((card) => (
                        <PlayingCard
                          key={card.id}
                          card={card}
                          badge={isEn ? "Hit" : "추가"}
                          badgeTone="red"
                        />
                      ))}
                    </div>

                    {hoverPeekEnabled && me.initialHand.length > 0 && (
                      <p className="text-[10px] text-zinc-400">
                        {isEn
                          ? "Hover over your hand to peek at hidden cards & total"
                          : "패 영역에 마우스를 올려 비공개 카드와 합계를 몰래 확인"}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-white/10 bg-black/40 py-6 text-center text-xs text-zinc-400">
                    {isEn
                      ? "You ran out of chips and are spectating."
                      : "칩을 모두 잃어 관전 중입니다."}
                  </div>
                )}
              </div>

              {/* 우측: 상황별 액션 컨트롤 */}
              <div className="lg:col-span-4">
                {/* 1장 공개 선택 */}
                {room.phase === "REVEAL_SELECT" && !me.eliminated && (
                  <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-black/55 p-3">
                    {me.selectedRevealIndex === null ? (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs text-zinc-200">
                            {isEn ? (
                              <>
                                Click <strong>1 card</strong> to reveal, then
                                confirm.
                              </>
                            ) : (
                              <>
                                공개할 카드 <strong>1장</strong>을 클릭한 뒤
                                확정하세요.
                              </>
                            )}
                          </p>
                          {room.turnStartedAt !== null && (
                            <TurnTimerBadge
                              key={`act-rev-${room.turnStartedAt}`}
                              turnStartedAt={room.turnStartedAt}
                              isEn={isEn}
                              compact
                            />
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={pendingRevealIdx === null || busy}
                          onClick={() => {
                            if (pendingRevealIdx !== null) {
                              onAction({
                                type: "SELECT_REVEAL_CARD",
                                cardIndex: pendingRevealIdx,
                              });
                              setPendingRevealIdx(null);
                            }
                          }}
                          className="w-full rounded-xl bg-red-600 py-2.5 text-sm font-extrabold text-white shadow hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {isEn
                            ? "Confirm Reveal Card"
                            : "선택한 카드 공개 확정"}
                        </button>
                      </>
                    ) : (
                      <p className="py-2 text-center text-xs font-medium text-zinc-300">
                        {isEn
                          ? "Locked in! Waiting for other players..."
                          : "선택 완료! 다른 플레이어 선택 대기 중..."}
                      </p>
                    )}
                  </div>
                )}

                {/* 1차 / 2차 베팅 */}
                {isBettingPhase && !me.eliminated && !me.folded && (
                  <div className="rounded-xl border border-white/10 bg-black/55 p-3">
                    {isMyTurn ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-1 text-[11px] text-zinc-300">
                          <span>
                            {isEn ? "My Bet " : "내 베팅 "}
                            <strong className="text-white">
                              {me.phaseBet}
                            </strong>{" "}
                            / {isEn ? "Current " : "기준 "}
                            <strong className="text-white">
                              {room.currentBet}
                            </strong>
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span>
                              {isEn ? "Max " : "최대 "}
                              <strong className="text-red-400">
                                {isEn ? `${maxPhaseBet}` : `${maxPhaseBet}칩`}
                              </strong>
                            </span>
                            {room.turnStartedAt !== null && (
                              <TurnTimerBadge
                                key={`act-bet-${room.turnStartedAt}`}
                                turnStartedAt={room.turnStartedAt}
                                isEn={isEn}
                                compact
                              />
                            )}
                          </div>
                        </div>

                        {canRaise && (
                          <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-950/30 px-2.5 py-1.5">
                            <span className="shrink-0 text-[11px] font-bold text-red-200">
                              {isEn ? "Raise" : "레이즈"}
                            </span>
                            <input
                              type="range"
                              min={minRaiseTo}
                              max={maxPhaseBet}
                              value={effectiveRaiseTo}
                              onChange={(e) =>
                                setRaiseInput(Number(e.target.value))
                              }
                              className="min-w-0 flex-1 accent-red-500"
                            />
                            <div className="flex shrink-0 items-center gap-1">
                              <input
                                type="number"
                                min={minRaiseTo}
                                max={maxPhaseBet}
                                value={effectiveRaiseTo}
                                onChange={(e) =>
                                  setRaiseInput(Number(e.target.value))
                                }
                                className="w-12 rounded border border-white/15 bg-black/60 py-0.5 text-center font-mono text-xs font-bold text-white"
                              />
                              <span className="text-[11px] text-zinc-400">
                                {isEn ? "c" : "칩"}
                              </span>
                            </div>
                          </div>
                        )}

                        <div
                          className={`grid gap-1.5 ${
                            canRaise ? "grid-cols-3" : "grid-cols-2"
                          }`}
                        >
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setRaiseInput(null);
                              onAction({ type: "BET_CALL" });
                            }}
                            className="whitespace-nowrap rounded-xl bg-zinc-100 px-1.5 py-2 text-xs font-extrabold text-zinc-950 hover:bg-white disabled:opacity-50"
                          >
                            {toCall === 0
                              ? isEn
                                ? "Check (0)"
                                : "체크 (0칩)"
                              : isEn
                                ? `Call (+${toCall})`
                                : `콜 (+${toCall}칩)`}
                          </button>
                          {canRaise && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                onAction({
                                  type: "BET_RAISE",
                                  raiseTo: effectiveRaiseTo,
                                });
                                setRaiseInput(null);
                              }}
                              className="whitespace-nowrap rounded-xl bg-red-600 px-1.5 py-2 text-xs font-extrabold text-white shadow hover:bg-red-500 disabled:opacity-50"
                            >
                              {isEn
                                ? `Raise (+${raiseCost})`
                                : `레이즈 (+${raiseCost})`}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setRaiseInput(null);
                              onAction({ type: "BET_FOLD" });
                            }}
                            className="whitespace-nowrap rounded-xl border border-red-500/40 bg-black/60 px-1.5 py-2 text-xs font-bold text-red-300 hover:bg-red-950/60 disabled:opacity-50"
                          >
                            {isEn ? "Fold" : "포기"}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="py-3 text-center text-xs text-zinc-300">
                        {isEn ? (
                          <>
                            Waiting for <strong>{turnPlayerName}</strong> to
                            bet...
                          </>
                        ) : (
                          <>
                            <strong>{turnPlayerName}</strong>님의 베팅을
                            기다리는 중...
                          </>
                        )}
                      </p>
                    )}
                  </div>
                )}

                {/* Hit / Stay */}
                {room.phase === "HIT_STAY" && !me.eliminated && !me.folded && (
                  <div className="rounded-xl border border-white/10 bg-black/55 p-3">
                    {isMyTurn ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs text-zinc-300">
                            {isEn ? "Extra card (" : "추가 공개 카드 선택 ("}
                            {isPeekingMySecret
                              ? isEn
                                ? "Sum "
                                : "전체 합 "
                              : isEn
                                ? "Open "
                                : "공개 합 "}
                            <strong className="text-white">
                              {isPeekingMySecret
                                ? mySum
                                : myPublicCards.length > 0
                                  ? myPublicSum
                                  : "-"}
                            </strong>{" "}
                            / {isEn ? "Limit " : "한계 "}
                            <strong className="text-red-400">
                              {room.limitNumber}
                            </strong>
                            )
                          </p>
                          {room.turnStartedAt !== null && (
                            <TurnTimerBadge
                              key={`act-hs-${room.turnStartedAt}`}
                              turnStartedAt={room.turnStartedAt}
                              isEn={isEn}
                              compact
                            />
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={busy || room.deck.length === 0}
                            onClick={() => onAction({ type: "HIT" })}
                            className="rounded-xl bg-red-600 py-2.5 text-sm font-extrabold text-white shadow-[0_4px_14px_rgba(220,38,38,0.4)] hover:bg-red-500 disabled:opacity-40"
                          >
                            {isEn ? "HIT (+1)" : "HIT (+1장)"}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onAction({ type: "STAY" })}
                            className="rounded-xl bg-zinc-100 py-2.5 text-sm font-extrabold text-zinc-950 shadow hover:bg-white disabled:opacity-40"
                          >
                            STAY
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="py-3 text-center text-xs text-zinc-300">
                        {me.stayed
                          ? isEn
                            ? `STAY locked · Waiting for ${turnPlayerName ?? "others"}...`
                            : `STAY 확정 · ${turnPlayerName ?? "상대"}님 대기 중...`
                          : isEn
                            ? `Waiting for ${turnPlayerName ?? "others"} (Hit / Stay)...`
                            : `${turnPlayerName ?? "상대"}님의 Hit / Stay 대기 중...`}
                      </p>
                    )}
                  </div>
                )}

                {/* 포기 / 탈락 / 결과 대기 중 안내 */}
                {(me.eliminated ||
                  me.folded ||
                  room.phase === "ROUND_RESULT" ||
                  room.phase === "GAME_OVER") && (
                  <div className="rounded-xl border border-white/10 bg-black/45 p-3 text-center text-xs text-zinc-400">
                    {room.phase === "ROUND_RESULT" ? (
                      amIFoldWinner ? (
                        isFoldWinnerRevealed ? (
                          <span className="font-semibold text-amber-200">
                            {isEn
                              ? "Your winning hand has been revealed."
                              : "승리 패를 모두에게 공개했습니다."}
                          </span>
                        ) : (
                          <div className="flex flex-col items-center gap-2">
                            <span className="text-[11px] text-zinc-300">
                              {isEn
                                ? "Fold victory! Reveal your hand if you'd like."
                                : "전원 포기 승리! 원하면 내 패를 공개할 수 있습니다."}
                            </span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                onAction({
                                  type: "REVEAL_FOLD_WIN_HAND",
                                  expectedRound: room.round,
                                })
                              }
                              className="w-full rounded-xl bg-amber-400 py-2 text-xs font-extrabold text-amber-950 shadow hover:bg-amber-300 disabled:opacity-50"
                            >
                              {isEn ? "Show My Hand" : "내 패 공개하기"}
                            </button>
                          </div>
                        )
                      ) : isEn ? (
                        "Check the round result panel."
                      ) : (
                        "중앙 결과 패널을 확인해 주세요."
                      )
                    ) : room.phase === "GAME_OVER" ? (
                      isEn ? (
                        "The game has ended."
                      ) : (
                        "게임이 종료되었습니다."
                      )
                    ) : me.eliminated ? (
                      isEn ? (
                        "Spectating the remaining players."
                      ) : (
                        "관전 모드로 진행 상황을 보고 있습니다."
                      )
                    ) : isEn ? (
                      "You folded. Waiting for the next round."
                    ) : (
                      "이번 라운드를 포기하고 다음 라운드를 대기 중입니다."
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}
      </div>

      {/* === 하단 플레이 로그 (한 화면 아래 영역, 필요 시 스크롤 확인) === */}
      <section className="mt-2 rounded-2xl border border-white/10 bg-black/50 px-4 py-3">
        <p className="text-xs font-bold uppercase tracking-wider text-zinc-400">
          {isEn ? `Play Log (${room.logs.length})` : `플레이 로그 (${room.logs.length})`}
        </p>
        <div className="mt-2 max-h-40 space-y-1 overflow-y-auto pr-1 text-xs text-zinc-300">
          {[...room.logs].reverse().map((log) => (
            <p key={log.id} className="leading-5">
              <span className="mr-2 font-mono text-[10px] text-red-400/75">
                R{log.round}
              </span>
              {localizeGameLog(log.message, locale)}
            </p>
          ))}
        </div>
      </section>
    </div>
  );
}
