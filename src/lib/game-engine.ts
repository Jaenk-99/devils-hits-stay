import type {
  Card,
  CardValue,
  GameAction,
  GameConfig,
  GameLogEntry,
  PlayerRoundResult,
  PlayerState,
  RoomState,
  RoundWinReason,
} from "@/types/game";

export const DECK_COMPOSITION: ReadonlyArray<{
  value: CardValue;
  count: number;
}> = [
  { value: 7, count: 1 },
  { value: 6, count: 2 },
  { value: 5, count: 3 },
  { value: 4, count: 4 },
  { value: 3, count: 5 },
  { value: 2, count: 6 },
  { value: 1, count: 7 },
  { value: -1, count: 7 },
];

export const RESULT_ADVANCE_MIN_SECONDS = 3;
export const RESULT_ADVANCE_MAX_SECONDS = 15;

export const DEFAULT_GAME_CONFIG: GameConfig = {
  startingChips: 30,
  minPlayers: 2,
  maxPlayers: 5,
  anteIncreaseInterval: 10,
  limitMin: 5,
  limitMax: 12,
  resultAdvanceSeconds: 5,
};

export function normalizeResultAdvanceSeconds(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_GAME_CONFIG.resultAdvanceSeconds;
  }
  const rounded = Math.floor(value);
  if (rounded <= 0) return 0;
  return Math.max(
    RESULT_ADVANCE_MIN_SECONDS,
    Math.min(RESULT_ADVANCE_MAX_SECONDS, rounded)
  );
}

export const TURN_TIMEOUT_SECONDS = 60;
const MAX_LOGS = 60;

export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const { value, count } of DECK_COMPOSITION) {
    for (let i = 1; i <= count; i += 1) {
      deck.push({
        id: `card_${value}_${i}`,
        value,
      });
    }
  }
  return deck;
}

export function shuffleArray<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function randomInt(
  min: number,
  max: number,
  rng: () => number = Math.random
): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

export function getAnteForRound(
  round: number,
  anteIncreaseInterval: number = DEFAULT_GAME_CONFIG.anteIncreaseInterval
): number {
  const safeRound = Math.max(1, round);
  const safeInterval = Math.max(1, anteIncreaseInterval);
  return 1 + Math.floor((safeRound - 1) / safeInterval);
}

/**
 * Firebase Realtime Database는 빈 배열을 생략하므로 읽은 상태를 안전하게 정규화합니다.
 */
export function normalizeRoomState(raw: RoomState): RoomState {
  const normalizedPlayers: Record<string, PlayerState> = {};
  const rawPlayers = raw.players ?? {};

  for (const [id, player] of Object.entries(rawPlayers)) {
    normalizedPlayers[id] = {
      ...player,
      initialHand: Array.isArray(player.initialHand) ? player.initialHand : [],
      extraCards: Array.isArray(player.extraCards) ? player.extraCards : [],
      selectedRevealIndex:
        typeof player.selectedRevealIndex === "number"
          ? player.selectedRevealIndex
          : null,
      revealedCardId: player.revealedCardId ?? null,
    };
  }

  const normalizedSummary = raw.roundSummary
    ? {
        ...raw.roundSummary,
        winnerIds: Array.isArray(raw.roundSummary.winnerIds)
          ? raw.roundSummary.winnerIds
          : [],
        foldWinnerRevealed: Boolean(raw.roundSummary.foldWinnerRevealed),
        results: Array.isArray(raw.roundSummary.results)
          ? raw.roundSummary.results.map((r) => ({
              ...r,
              cards: Array.isArray(r.cards) ? r.cards : [],
            }))
          : [],
      }
    : null;

  return {
    ...raw,
    isPublic: Boolean(raw.isPublic),
    title: typeof raw.title === "string" ? raw.title : "",
    config: {
      ...DEFAULT_GAME_CONFIG,
      ...(raw.config ?? {}),
      resultAdvanceSeconds: normalizeResultAdvanceSeconds(
        raw.config?.resultAdvanceSeconds
      ),
    },
    limitNumber: typeof raw.limitNumber === "number" ? raw.limitNumber : null,
    seatOrder: Array.isArray(raw.seatOrder) ? raw.seatOrder : [],
    turnPlayerId: raw.turnPlayerId ?? null,
    turnStartedAt:
      typeof raw.turnStartedAt === "number" ? raw.turnStartedAt : null,
    deck: Array.isArray(raw.deck) ? raw.deck : [],
    players: normalizedPlayers,
    reactions: raw.reactions ?? {},
    roundSummary: normalizedSummary,
    championId: raw.championId ?? null,
    logs: Array.isArray(raw.logs) ? raw.logs : [],
  };
}

export function createInitialRoom(params: {
  code: string;
  hostId: string;
  hostName: string;
  startingChips?: number;
  resultAdvanceSeconds?: number;
  isPublic?: boolean;
  title?: string;
  now?: number;
}): RoomState {
  const now = params.now ?? Date.now();
  const startingChips = Math.max(
    5,
    Math.min(500, Math.floor(params.startingChips ?? DEFAULT_GAME_CONFIG.startingChips))
  );
  const resultAdvanceSeconds = normalizeResultAdvanceSeconds(
    params.resultAdvanceSeconds
  );
  const isPublic = params.isPublic ?? true;
  const title = (params.title ?? "").trim().slice(0, 30);

  const hostPlayer: PlayerState = createPlayerState(
    params.hostId,
    params.hostName,
    startingChips,
    now
  );

  return {
    code: params.code,
    hostId: params.hostId,
    isPublic,
    title,
    createdAt: now,
    updatedAt: now,
    config: {
      ...DEFAULT_GAME_CONFIG,
      startingChips,
      resultAdvanceSeconds,
    },
    phase: "LOBBY",
    round: 0,
    ante: 1,
    limitNumber: null,
    pot: 0,
    currentBet: 0,
    seatOrder: [],
    firstPlayerSeatIndex: 0,
    turnPlayerId: null,
    turnStartedAt: null,
    deck: [],
    players: {
      [params.hostId]: hostPlayer,
    },
    reactions: {},
    roundSummary: null,
    championId: null,
    logs: [
      createLogEntry(
        0,
        `${hostPlayer.name}님이 방을 생성했습니다. (시작 칩 ${startingChips}개)`,
        now
      ),
    ],
  };
}

export function createPlayerState(
  id: string,
  name: string,
  chips: number,
  joinedAt: number = Date.now()
): PlayerState {
  return {
    id,
    name: name.trim(),
    joinedAt,
    connected: true,
    chips,
    eliminated: false,
    folded: false,
    stayed: false,
    roundBet: 0,
    phaseBet: 0,
    actedInPhase: false,
    initialHand: [],
    selectedRevealIndex: null,
    revealedCardId: null,
    extraCards: [],
  };
}

function createLogEntry(
  round: number,
  message: string,
  timestamp: number
): GameLogEntry {
  return {
    id: `${timestamp}_${Math.random().toString(36).slice(2, 8)}`,
    round,
    message,
    timestamp,
  };
}

function appendLog(room: RoomState, message: string, now: number): void {
  room.logs = [...room.logs, createLogEntry(room.round, message, now)].slice(
    -MAX_LOGS
  );
}

export function getPlayerCards(player: PlayerState): Card[] {
  return [...player.initialHand, ...player.extraCards];
}

export function getCardSum(cards: Card[]): number {
  return cards.reduce((sum, card) => sum + card.value, 0);
}

export function getAlivePlayerIds(room: RoomState): string[] {
  return room.seatOrder.filter((id) => {
    const p = room.players[id];
    return p != null && !p.eliminated;
  });
}

export function getActivePlayerIds(room: RoomState): string[] {
  return room.seatOrder.filter((id) => {
    const p = room.players[id];
    return p != null && !p.eliminated && !p.folded;
  });
}

/**
 * 현재 베팅 단계에서 레이즈 가능한 최대 총 베팅액.
 * "가장 적은 칩을 보유한 참여 플레이어의 칩 개수를 넘을 수 없다" 규칙을
 * 현재 베팅 라운드 시작 시점 가용 칩(chips + phaseBet)의 최솟값으로 보장합니다.
 */
export function getMaxPhaseBet(room: RoomState): number {
  const activeIds = getActivePlayerIds(room);
  if (activeIds.length === 0) return 0;

  let minTotalAvailable = Infinity;
  for (const id of activeIds) {
    const p = room.players[id];
    const availableInPhase = p.chips + p.phaseBet;
    if (availableInPhase < minTotalAvailable) {
      minTotalAvailable = availableInPhase;
    }
  }
  return Number.isFinite(minTotalAvailable) ? Math.max(0, minTotalAvailable) : 0;
}

function findFirstMatchingSeat(
  room: RoomState,
  startIndex: number,
  predicate: (player: PlayerState) => boolean
): string | null {
  const total = room.seatOrder.length;
  if (total === 0) return null;

  for (let offset = 0; offset < total; offset += 1) {
    const idx = (startIndex + offset) % total;
    const id = room.seatOrder[idx];
    const player = room.players[id];
    if (player && predicate(player)) {
      return id;
    }
  }
  return null;
}

function findNextMatchingAfter(
  room: RoomState,
  currentPlayerId: string,
  predicate: (player: PlayerState) => boolean
): string | null {
  const total = room.seatOrder.length;
  const currentIdx = room.seatOrder.indexOf(currentPlayerId);
  if (currentIdx === -1 || total === 0) return null;

  for (let offset = 1; offset <= total; offset += 1) {
    const idx = (currentIdx + offset) % total;
    const id = room.seatOrder[idx];
    const player = room.players[id];
    if (player && predicate(player)) {
      return id;
    }
  }
  return null;
}

function getClockwiseDistance(
  seatOrder: string[],
  fromSeatIndex: number,
  playerId: string
): number {
  const idx = seatOrder.indexOf(playerId);
  if (idx === -1 || seatOrder.length === 0) return Number.MAX_SAFE_INTEGER;
  return (idx - fromSeatIndex + seatOrder.length) % seatOrder.length;
}

function setupRound(
  room: RoomState,
  nextRoundNumber: number,
  firstPlayerSeatIndex: number,
  rng: () => number,
  now: number
): void {
  const ante = getAnteForRound(
    nextRoundNumber,
    room.config.anteIncreaseInterval
  );
  const limitNumber = randomInt(
    room.config.limitMin,
    room.config.limitMax,
    rng
  );
  const deck = shuffleArray(createDeck(), rng);

  room.round = nextRoundNumber;
  room.ante = ante;
  room.limitNumber = limitNumber;
  room.pot = 0;
  room.currentBet = 0;
  room.firstPlayerSeatIndex = firstPlayerSeatIndex;
  room.turnPlayerId = null;
  room.turnStartedAt = now;
  room.roundSummary = null;
  room.phase = "REVEAL_SELECT";

  for (const id of room.seatOrder) {
    const player = room.players[id];
    if (!player) continue;

    if (player.eliminated || player.chips <= 0) {
      player.eliminated = true;
      player.folded = true;
      player.stayed = true;
      player.roundBet = 0;
      player.phaseBet = 0;
      player.actedInPhase = true;
      player.initialHand = [];
      player.selectedRevealIndex = null;
      player.revealedCardId = null;
      player.extraCards = [];
      continue;
    }

    const paidAnte = Math.min(player.chips, ante);
    player.chips -= paidAnte;
    room.pot += paidAnte;

    const hand: Card[] = [];
    for (let i = 0; i < 3; i += 1) {
      const drawn = deck.pop();
      if (drawn) hand.push(drawn);
    }

    player.folded = false;
    player.stayed = false;
    player.roundBet = paidAnte;
    player.phaseBet = 0;
    player.actedInPhase = false;
    player.initialHand = hand;
    player.selectedRevealIndex = null;
    player.revealedCardId = null;
    player.extraCards = [];
  }

  room.deck = deck;

  const firstPlayerId = room.seatOrder[firstPlayerSeatIndex];
  const firstPlayerName = room.players[firstPlayerId]?.name ?? "플레이어";
  appendLog(
    room,
    `[라운드 ${nextRoundNumber}] 선: ${firstPlayerName} | 기본 베팅 ${ante}칩 | 한계 숫자 ${limitNumber}`,
    now
  );
}

function enterBettingPhase(
  room: RoomState,
  targetPhase: "BETTING_1" | "BETTING_2",
  now: number
): void {
  const activeIds = getActivePlayerIds(room);
  room.currentBet = 0;

  for (const id of activeIds) {
    const p = room.players[id];
    p.phaseBet = 0;
    p.actedInPhase = false;
  }

  const maxBet = getMaxPhaseBet(room);
  if (maxBet <= 0) {
    if (targetPhase === "BETTING_1") {
      appendLog(
        room,
        "보유 칩이 0개인 참여자가 있어 1차 베팅을 생략하고 Hit/Stay로 이동합니다.",
        now
      );
      enterHitStayPhase(room, now);
    } else {
      appendLog(
        room,
        "보유 칩이 0개인 참여자가 있어 2차 베팅을 생략하고 카드를 공개합니다.",
        now
      );
      resolveShowdown(room, now);
    }
    return;
  }

  room.phase = targetPhase;
  room.turnPlayerId = findFirstMatchingSeat(
    room,
    room.firstPlayerSeatIndex,
    (p) => !p.eliminated && !p.folded
  );
  room.turnStartedAt = now;
  appendLog(
    room,
    targetPhase === "BETTING_1"
      ? "1차 베팅을 시작합니다."
      : "2차 베팅을 시작합니다.",
    now
  );
}

function enterHitStayPhase(room: RoomState, now: number): void {
  const activeIds = getActivePlayerIds(room);
  for (const id of activeIds) {
    room.players[id].stayed = false;
  }

  if (room.deck.length === 0) {
    appendLog(room, "추가 카드가 남아 있지 않아 2차 베팅으로 이동합니다.", now);
    enterBettingPhase(room, "BETTING_2", now);
    return;
  }

  room.phase = "HIT_STAY";
  room.turnPlayerId = findFirstMatchingSeat(
    room,
    room.firstPlayerSeatIndex,
    (p) => !p.eliminated && !p.folded
  );
  room.turnStartedAt = now;
  appendLog(room, "추가 카드 단계(Hit / Stay)를 시작합니다.", now);
}

function finalizePayoutAndRoundResult(
  room: RoomState,
  winnerIds: string[],
  winReason: RoundWinReason,
  now: number
): void {
  const limit = room.limitNumber ?? 0;
  const sortedWinners = [...winnerIds].sort(
    (a, b) =>
      getClockwiseDistance(room.seatOrder, room.firstPlayerSeatIndex, a) -
      getClockwiseDistance(room.seatOrder, room.firstPlayerSeatIndex, b)
  );

  const payoutMap: Record<string, number> = {};
  if (sortedWinners.length > 0) {
    const baseShare = Math.floor(room.pot / sortedWinners.length);
    const remainder = room.pot % sortedWinners.length;

    sortedWinners.forEach((id, index) => {
      const share = baseShare + (index < remainder ? 1 : 0);
      payoutMap[id] = share;
      const p = room.players[id];
      if (p) {
        p.chips += share;
      }
    });
  }

  const isFoldWin = winReason === "FOLD_WIN";

  const results: PlayerRoundResult[] = room.seatOrder
    .filter((id) => room.players[id] && !room.players[id].eliminated)
    .map((id) => {
      const p = room.players[id];
      const revealedInitial = p.initialHand.filter(
        (c) => c.id === p.revealedCardId
      );
      const cards = isFoldWin
        ? [...revealedInitial, ...p.extraCards]
        : getPlayerCards(p);
      const sum = getCardSum(cards);
      return {
        playerId: id,
        name: p.name,
        cards,
        sum,
        cardCount: getPlayerCards(p).length,
        isBust: isFoldWin ? false : sum > limit,
        folded: p.folded,
        payout: payoutMap[id] ?? 0,
        isWinner: sortedWinners.includes(id),
      };
    });

  // 칩을 모두 잃은 플레이어 탈락 처리
  for (const id of room.seatOrder) {
    const p = room.players[id];
    if (p && !p.eliminated && p.chips <= 0) {
      p.eliminated = true;
      appendLog(room, `${p.name}님이 칩을 모두 잃어 탈락했습니다.`, now);
    }
  }

  room.roundSummary = {
    round: room.round,
    limitNumber: limit,
    pot: room.pot,
    winReason,
    winnerIds: sortedWinners,
    foldWinnerRevealed: false,
    results,
  };
  room.phase = "ROUND_RESULT";
  room.turnPlayerId = null;
  room.turnStartedAt = null;

  const winnerNames = sortedWinners
    .map((id) => room.players[id]?.name ?? "플레이어")
    .join(", ");

  if (winReason === "FOLD_WIN") {
    appendLog(
      room,
      `다른 플레이어가 모두 포기하여 ${winnerNames}님이 ${room.pot}칩을 획득했습니다.`,
      now
    );
  } else if (winReason === "ALL_BUST_DRAW") {
    appendLog(
      room,
      `모든 참여자가 한계 숫자(${limit})를 초과해 무승부! (${winnerNames} 분배)`,
      now
    );
  } else if (winReason === "TIE_DRAW") {
    appendLog(
      room,
      `동점으로 무승부! ${winnerNames}님이 ${room.pot}칩을 나눠 가졌습니다.`,
      now
    );
  } else {
    appendLog(
      room,
      `${winnerNames}님이 쇼다운에서 승리해 ${room.pot}칩을 획득했습니다!`,
      now
    );
  }
}

function resolveShowdown(room: RoomState, now: number): void {
  const activeIds = getActivePlayerIds(room);
  const limit = room.limitNumber ?? 0;

  if (activeIds.length === 1) {
    finalizePayoutAndRoundResult(room, activeIds, "FOLD_WIN", now);
    return;
  }

  const evaluated = activeIds.map((id) => {
    const cards = getPlayerCards(room.players[id]);
    const sum = getCardSum(cards);
    return {
      id,
      sum,
      cardCount: cards.length,
      isBust: sum > limit,
    };
  });

  const nonBust = evaluated.filter((item) => !item.isBust);
  if (nonBust.length === 0) {
    finalizePayoutAndRoundResult(room, activeIds, "ALL_BUST_DRAW", now);
    return;
  }

  const maxSum = Math.max(...nonBust.map((item) => item.sum));
  const bestBySum = nonBust.filter((item) => item.sum === maxSum);
  const maxCardCount = Math.max(...bestBySum.map((item) => item.cardCount));
  const winners = bestBySum
    .filter((item) => item.cardCount === maxCardCount)
    .map((item) => item.id);

  finalizePayoutAndRoundResult(
    room,
    winners,
    winners.length > 1 ? "TIE_DRAW" : "SHOWDOWN_WIN",
    now
  );
}

export function applyGameAction(
  inputRoom: RoomState,
  actorId: string,
  action: GameAction,
  options?: { rng?: () => number; now?: number }
): RoomState {
  const rng = options?.rng ?? Math.random;
  const now = options?.now ?? Date.now();
  const room = normalizeRoomState(structuredClone(inputRoom));

  switch (action.type) {
    case "START_GAME": {
      if (room.phase !== "LOBBY") {
        throw new Error("대기실 상태에서만 게임을 시작할 수 있습니다.");
      }
      if (room.hostId !== actorId) {
        throw new Error("방장만 게임을 시작할 수 있습니다.");
      }
      const playerIds = Object.keys(room.players);
      if (playerIds.length < room.config.minPlayers) {
        throw new Error(
          `최소 ${room.config.minPlayers}명 이상 모여야 게임을 시작할 수 있습니다.`
        );
      }
      if (playerIds.length > room.config.maxPlayers) {
        throw new Error(
          `최대 ${room.config.maxPlayers}명까지만 참여할 수 있습니다.`
        );
      }

      const shuffledOrder = shuffleArray(playerIds, rng);
      room.seatOrder = shuffledOrder;
      room.championId = null;

      for (const id of shuffledOrder) {
        room.players[id].chips = room.config.startingChips;
        room.players[id].eliminated = false;
      }

      const orderNames = shuffledOrder
        .map((id, idx) => `${idx + 1}. ${room.players[id].name}`)
        .join(" → ");
      appendLog(room, `플레이어 순서가 결정되었습니다: ${orderNames}`, now);

      setupRound(room, 1, 0, rng, now);
      room.updatedAt = now;
      return room;
    }

    case "SELECT_REVEAL_CARD": {
      if (room.phase !== "REVEAL_SELECT") {
        throw new Error("현재는 공개 카드를 선택하는 단계가 아닙니다.");
      }
      const player = room.players[actorId];
      if (!player || player.eliminated) {
        throw new Error("라운드에 참여 중인 플레이어가 아닙니다.");
      }
      if (player.selectedRevealIndex !== null) {
        throw new Error("이미 공개할 카드를 선택했습니다.");
      }
      if (
        !Number.isInteger(action.cardIndex) ||
        action.cardIndex < 0 ||
        action.cardIndex >= player.initialHand.length
      ) {
        throw new Error("올바른 카드를 선택해 주세요.");
      }

      player.selectedRevealIndex = action.cardIndex;

      const aliveIds = getAlivePlayerIds(room);
      const everyoneSelected = aliveIds.every(
        (id) => room.players[id].selectedRevealIndex !== null
      );

      if (everyoneSelected) {
        for (const id of aliveIds) {
          const p = room.players[id];
          const chosen = p.initialHand[p.selectedRevealIndex!];
          p.revealedCardId = chosen?.id ?? null;
        }
        appendLog(room, "모든 플레이어의 1장 공개 카드가 일괄 공개되었습니다.", now);
        enterBettingPhase(room, "BETTING_1", now);
      }

      room.updatedAt = now;
      return room;
    }

    case "BET_CALL":
    case "BET_RAISE":
    case "BET_FOLD": {
      if (room.phase !== "BETTING_1" && room.phase !== "BETTING_2") {
        throw new Error("현재는 베팅 단계가 아닙니다.");
      }
      if (room.turnPlayerId !== actorId) {
        throw new Error("현재 본인의 베팅 차례가 아닙니다.");
      }
      const player = room.players[actorId];
      if (!player || player.eliminated || player.folded) {
        throw new Error("베팅할 수 없는 플레이어입니다.");
      }

      const maxPhaseBet = getMaxPhaseBet(room);

      if (action.type === "BET_FOLD") {
        player.folded = true;
        player.actedInPhase = true;
        appendLog(room, `${player.name}님이 포기했습니다.`, now);

        const remainingActive = getActivePlayerIds(room);
        if (remainingActive.length === 1) {
          finalizePayoutAndRoundResult(room, remainingActive, "FOLD_WIN", now);
          room.updatedAt = now;
          return room;
        }
      } else if (action.type === "BET_CALL") {
        const toCall = Math.max(0, room.currentBet - player.phaseBet);
        if (toCall > player.chips) {
          throw new Error("보유 칩이 부족합니다.");
        }
        player.chips -= toCall;
        player.phaseBet += toCall;
        player.roundBet += toCall;
        room.pot += toCall;
        player.actedInPhase = true;

        if (toCall === 0) {
          appendLog(room, `${player.name}님이 체크(0칩)했습니다.`, now);
        } else {
          appendLog(
            room,
            `${player.name}님이 ${toCall}칩 콜했습니다. (이번 베팅 ${player.phaseBet}칩)`,
            now
          );
        }
      } else {
        const raiseTo = Math.floor(action.raiseTo);
        if (!Number.isFinite(raiseTo) || raiseTo <= room.currentBet) {
          throw new Error(
            `레이즈는 현재 베팅(${room.currentBet}칩)보다 커야 합니다.`
          );
        }
        if (raiseTo > maxPhaseBet) {
          throw new Error(
            `최대 레이즈 한도(${maxPhaseBet}칩)를 초과할 수 없습니다.`
          );
        }

        const cost = raiseTo - player.phaseBet;
        if (cost > player.chips) {
          throw new Error("보유 칩이 부족합니다.");
        }

        player.chips -= cost;
        player.phaseBet = raiseTo;
        player.roundBet += cost;
        room.pot += cost;
        room.currentBet = raiseTo;

        for (const id of getActivePlayerIds(room)) {
          room.players[id].actedInPhase = id === actorId;
        }

        appendLog(
          room,
          `${player.name}님이 ${raiseTo}칩으로 레이즈했습니다. (+${cost}칩)`,
          now
        );
      }

      const activeIds = getActivePlayerIds(room);
      const isBettingComplete = activeIds.every((id) => {
        const p = room.players[id];
        return p.actedInPhase && p.phaseBet === room.currentBet;
      });

      if (isBettingComplete) {
        if (room.phase === "BETTING_1") {
          enterHitStayPhase(room, now);
        } else {
          resolveShowdown(room, now);
        }
      } else {
        room.turnPlayerId = findNextMatchingAfter(
          room,
          actorId,
          (p) => !p.eliminated && !p.folded
        );
        room.turnStartedAt = now;
      }

      room.updatedAt = now;
      return room;
    }

    case "HIT":
    case "STAY": {
      if (room.phase !== "HIT_STAY") {
        throw new Error("현재는 Hit / Stay 단계가 아닙니다.");
      }
      if (room.turnPlayerId !== actorId) {
        throw new Error("현재 본인의 차례가 아닙니다.");
      }
      const player = room.players[actorId];
      if (!player || player.eliminated || player.folded || player.stayed) {
        throw new Error("Hit 또는 Stay를 선택할 수 없는 상태입니다.");
      }

      if (action.type === "HIT") {
        const card = room.deck.pop();
        if (!card) {
          throw new Error("남은 추가 카드가 없습니다.");
        }
        player.extraCards = [...player.extraCards, card];
        appendLog(
          room,
          `${player.name}님이 Hit을 선택해 [${card.value}] 카드를 공개했습니다.`,
          now
        );
      } else {
        player.stayed = true;
        appendLog(room, `${player.name}님이 Stay를 선택했습니다.`, now);
      }

      const activeIds = getActivePlayerIds(room);
      const remainingHitters = activeIds.filter((id) => !room.players[id].stayed);

      if (room.deck.length === 0 || remainingHitters.length === 0) {
        if (room.deck.length === 0) {
          appendLog(room, "추가 카드가 모두 소진되었습니다.", now);
        } else {
          appendLog(room, "모든 참여자가 Stay를 선택했습니다.", now);
        }
        enterBettingPhase(room, "BETTING_2", now);
      } else {
        room.turnPlayerId = findNextMatchingAfter(
          room,
          actorId,
          (p) => !p.eliminated && !p.folded && !p.stayed
        );
        room.turnStartedAt = now;
      }

      room.updatedAt = now;
      return room;
    }

    case "REVEAL_FOLD_WIN_HAND": {
      if (room.phase !== "ROUND_RESULT" || !room.roundSummary) {
        throw new Error("라운드 결과 확인 단계에서만 패를 공개할 수 있습니다.");
      }
      if (
        typeof action.expectedRound === "number" &&
        room.round !== action.expectedRound
      ) {
        throw new Error("이미 다음 라운드로 진행되었습니다.");
      }
      if (room.roundSummary.winReason !== "FOLD_WIN") {
        throw new Error("전원 포기 승리 시에만 패 공개를 선택할 수 있습니다.");
      }
      if (!room.roundSummary.winnerIds.includes(actorId)) {
        throw new Error("해당 라운드의 승리 플레이어만 패를 공개할 수 있습니다.");
      }
      if (room.roundSummary.foldWinnerRevealed) {
        return room;
      }

      const winner = room.players[actorId];
      if (!winner) {
        throw new Error("플레이어 정보를 찾을 수 없습니다.");
      }

      const fullCards = getPlayerCards(winner);
      const fullSum = getCardSum(fullCards);
      const limit = room.roundSummary.limitNumber;
      const isBust = fullSum > limit;

      room.roundSummary = {
        ...room.roundSummary,
        foldWinnerRevealed: true,
        results: room.roundSummary.results.map((res) =>
          res.playerId === actorId
            ? {
                ...res,
                cards: fullCards,
                sum: fullSum,
                cardCount: fullCards.length,
                isBust,
              }
            : res
        ),
      };

      const cardList = fullCards.map((c) => `[${c.value}]`).join(" ");
      appendLog(
        room,
        `${winner.name}님이 승리 패를 공개했습니다! (${cardList} · 합 ${fullSum}${isBust ? ", 버스트" : ""})`,
        now
      );

      room.updatedAt = now;
      return room;
    }

    case "AUTO_ACT_DISCONNECTED": {
      if (
        room.phase !== "REVEAL_SELECT" &&
        room.phase !== "BETTING_1" &&
        room.phase !== "HIT_STAY" &&
        room.phase !== "BETTING_2"
      ) {
        return room;
      }
      if (!room.players[actorId]) {
        throw new Error("방에 참여 중인 플레이어만 진행할 수 있습니다.");
      }

      const target = room.players[action.targetPlayerId];
      if (!target || target.eliminated || target.connected) {
        return room;
      }

      if (room.phase === "REVEAL_SELECT") {
        if (target.selectedRevealIndex !== null) return room;
        appendLog(
          room,
          `${target.name}님이 연결이 끊겨 1장 공개 카드를 자동 선택했습니다.`,
          now
        );
        return applyGameAction(
          room,
          target.id,
          { type: "SELECT_REVEAL_CARD", cardIndex: 0 },
          options
        );
      }

      if (room.turnPlayerId !== target.id || target.folded) {
        return room;
      }

      if (room.phase === "BETTING_1" || room.phase === "BETTING_2") {
        appendLog(
          room,
          `${target.name}님이 연결이 끊겨 자동 포기 처리되었습니다.`,
          now
        );
        return applyGameAction(room, target.id, { type: "BET_FOLD" }, options);
      }

      if (target.stayed) return room;
      appendLog(
        room,
        `${target.name}님이 연결이 끊겨 자동 Stay 처리되었습니다.`,
        now
      );
      return applyGameAction(room, target.id, { type: "STAY" }, options);
    }

    case "FORFEIT_DISCONNECTED": {
      if (room.phase === "LOBBY" || room.phase === "GAME_OVER") {
        return room;
      }
      if (!room.players[actorId]) {
        throw new Error("방에 참여 중인 플레이어만 진행할 수 있습니다.");
      }

      const target = room.players[action.targetPlayerId];
      if (!target || target.eliminated || target.connected) {
        return room;
      }

      target.eliminated = true;
      target.folded = true;
      target.stayed = true;
      target.actedInPhase = true;
      target.chips = 0;

      appendLog(
        room,
        `${target.name}님이 30초 이상 미복귀하여 기권 탈락했습니다.`,
        now
      );

      // 방장이 기권 탈락한 경우 접속 중인 다른 참가자에게 방장 자동 위임
      if (room.hostId === target.id) {
        const nextHost =
          Object.values(room.players)
            .filter((p) => p.id !== target.id && p.connected && !p.eliminated)
            .sort((a, b) => a.joinedAt - b.joinedAt)[0] ??
          Object.values(room.players)
            .filter((p) => p.id !== target.id && p.connected)
            .sort((a, b) => a.joinedAt - b.joinedAt)[0] ??
          Object.values(room.players)
            .filter((p) => p.id !== target.id)
            .sort((a, b) => a.joinedAt - b.joinedAt)[0];

        if (nextHost) {
          room.hostId = nextHost.id;
        }
      }

      const aliveIds = getAlivePlayerIds(room);
      const activeIds = getActivePlayerIds(room);

      if (room.phase === "REVEAL_SELECT") {
        if (aliveIds.length <= 1) {
          finalizePayoutAndRoundResult(room, aliveIds, "FOLD_WIN", now);
        } else if (
          aliveIds.every((id) => room.players[id].selectedRevealIndex !== null)
        ) {
          for (const id of aliveIds) {
            const p = room.players[id];
            const chosen = p.initialHand[p.selectedRevealIndex!];
            p.revealedCardId = chosen?.id ?? null;
          }
          appendLog(
            room,
            "모든 플레이어의 1장 공개 카드가 일괄 공개되었습니다.",
            now
          );
          enterBettingPhase(room, "BETTING_1", now);
        }
      } else if (room.phase === "BETTING_1" || room.phase === "BETTING_2") {
        if (activeIds.length <= 1) {
          finalizePayoutAndRoundResult(room, activeIds, "FOLD_WIN", now);
        } else {
          const isBettingComplete = activeIds.every((id) => {
            const p = room.players[id];
            return p.actedInPhase && p.phaseBet === room.currentBet;
          });
          if (isBettingComplete) {
            if (room.phase === "BETTING_1") {
              enterHitStayPhase(room, now);
            } else {
              resolveShowdown(room, now);
            }
          } else if (room.turnPlayerId === target.id) {
            room.turnPlayerId = findNextMatchingAfter(
              room,
              target.id,
              (p) => !p.eliminated && !p.folded
            );
            room.turnStartedAt = now;
          }
        }
      } else if (room.phase === "HIT_STAY") {
        if (activeIds.length <= 1) {
          finalizePayoutAndRoundResult(room, activeIds, "FOLD_WIN", now);
        } else {
          const remainingHitters = activeIds.filter(
            (id) => !room.players[id].stayed
          );
          if (room.deck.length === 0 || remainingHitters.length === 0) {
            enterBettingPhase(room, "BETTING_2", now);
          } else if (room.turnPlayerId === target.id) {
            room.turnPlayerId = findNextMatchingAfter(
              room,
              target.id,
              (p) => !p.eliminated && !p.folded && !p.stayed
            );
            room.turnStartedAt = now;
          }
        }
      }

      room.updatedAt = now;
      return room;
    }

    case "TURN_TIMEOUT": {
      if (
        room.phase !== "REVEAL_SELECT" &&
        room.phase !== "BETTING_1" &&
        room.phase !== "HIT_STAY" &&
        room.phase !== "BETTING_2"
      ) {
        return room;
      }
      if (!room.players[actorId]) {
        throw new Error("방에 참여 중인 플레이어만 진행할 수 있습니다.");
      }
      if (room.turnStartedAt !== action.expectedTurnStartedAt) {
        return room;
      }

      if (room.phase === "REVEAL_SELECT") {
        const aliveIds = getAlivePlayerIds(room);
        const pendingIds = aliveIds.filter(
          (id) => room.players[id].selectedRevealIndex === null
        );
        if (pendingIds.length === 0) return room;

        for (const id of pendingIds) {
          const p = room.players[id];
          p.selectedRevealIndex = 0;
          appendLog(
            room,
            `시간 초과로 ${p.name}님의 1장 공개 카드가 자동 선택되었습니다.`,
            now
          );
        }
        for (const id of aliveIds) {
          const p = room.players[id];
          const chosen = p.initialHand[p.selectedRevealIndex!];
          p.revealedCardId = chosen?.id ?? null;
        }
        appendLog(
          room,
          "모든 플레이어의 1장 공개 카드가 일괄 공개되었습니다.",
          now
        );
        enterBettingPhase(room, "BETTING_1", now);
        room.updatedAt = now;
        return room;
      }

      const targetId = room.turnPlayerId;
      if (!targetId) return room;
      const target = room.players[targetId];
      if (!target || target.eliminated || target.folded) return room;

      if (room.phase === "BETTING_1" || room.phase === "BETTING_2") {
        const toCall = Math.max(0, room.currentBet - target.phaseBet);
        if (toCall === 0) {
          appendLog(
            room,
            `시간 초과로 ${target.name}님이 자동 체크(0칩) 처리되었습니다.`,
            now
          );
          return applyGameAction(room, targetId, { type: "BET_CALL" }, options);
        }
        appendLog(
          room,
          `시간 초과로 ${target.name}님이 자동 포기 처리되었습니다.`,
          now
        );
        return applyGameAction(room, targetId, { type: "BET_FOLD" }, options);
      }

      if (target.stayed) return room;
      appendLog(
        room,
        `시간 초과로 ${target.name}님이 자동 Stay 처리되었습니다.`,
        now
      );
      return applyGameAction(room, targetId, { type: "STAY" }, options);
    }

    case "NEXT_ROUND": {
      if (room.phase !== "ROUND_RESULT") {
        throw new Error("라운드 결과 확인 단계에서만 다음으로 진행할 수 있습니다.");
      }
      if (!room.players[actorId]) {
        throw new Error("방에 참여 중인 플레이어만 진행할 수 있습니다.");
      }
      if (
        room.config.resultAdvanceSeconds === 0 &&
        room.hostId !== actorId
      ) {
        throw new Error("방장만 다음 라운드를 시작할 수 있습니다.");
      }
      if (
        typeof action.expectedRound === "number" &&
        room.round !== action.expectedRound
      ) {
        throw new Error("이미 다음 라운드로 진행되었습니다.");
      }

      const aliveIds = getAlivePlayerIds(room);
      if (aliveIds.length <= 1) {
        room.phase = "GAME_OVER";
        room.championId = aliveIds[0] ?? null;
        room.turnPlayerId = null;
        room.turnStartedAt = null;
        const champName = room.championId
          ? room.players[room.championId]?.name
          : "없음";
        appendLog(room, `게임 종료! 최종 우승자는 ${champName}님입니다!`, now);
        room.updatedAt = now;
        return room;
      }

      const nextFirstPlayerId = findFirstMatchingSeat(
        room,
        (room.firstPlayerSeatIndex + 1) % room.seatOrder.length,
        (p) => !p.eliminated
      );
      const nextFirstIndex = nextFirstPlayerId
        ? room.seatOrder.indexOf(nextFirstPlayerId)
        : 0;

      setupRound(room, room.round + 1, nextFirstIndex, rng, now);
      room.updatedAt = now;
      return room;
    }

    case "RESET_TO_LOBBY": {
      if (room.hostId !== actorId) {
        throw new Error("방장만 대기실로 초기화할 수 있습니다.");
      }
      room.phase = "LOBBY";
      room.round = 0;
      room.ante = 1;
      room.limitNumber = null;
      room.pot = 0;
      room.currentBet = 0;
      room.seatOrder = [];
      room.firstPlayerSeatIndex = 0;
      room.turnPlayerId = null;
      room.turnStartedAt = null;
      room.deck = [];
      room.roundSummary = null;
      room.championId = null;

      for (const player of Object.values(room.players)) {
        player.chips = room.config.startingChips;
        player.eliminated = false;
        player.folded = false;
        player.stayed = false;
        player.roundBet = 0;
        player.phaseBet = 0;
        player.actedInPhase = false;
        player.initialHand = [];
        player.selectedRevealIndex = null;
        player.revealedCardId = null;
        player.extraCards = [];
      }

      appendLog(room, "새 게임을 위해 대기실로 돌아왔습니다.", now);
      room.updatedAt = now;
      return room;
    }
  }
}
