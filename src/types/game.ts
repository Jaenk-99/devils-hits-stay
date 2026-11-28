export type CardValue = 7 | 6 | 5 | 4 | 3 | 2 | 1 | -1;

export interface Card {
  id: string;
  value: CardValue;
}

export type GamePhase =
  | "LOBBY"
  | "REVEAL_SELECT"
  | "BETTING_1"
  | "HIT_STAY"
  | "BETTING_2"
  | "ROUND_RESULT"
  | "GAME_OVER";

export interface GameConfig {
  startingChips: number;
  maxPlayers: number;
  minPlayers: number;
  anteIncreaseInterval: number;
  limitMin: number;
  limitMax: number;
  /** 라운드 결과창 전환 시간(초): 0 = 방장 수동 진행, 3~15 = 해당 초 후 자동 진행 */
  resultAdvanceSeconds: number;
}

export interface PlayerState {
  id: string;
  name: string;
  joinedAt: number;
  connected: boolean;
  chips: number;
  eliminated: boolean;
  folded: boolean;
  stayed: boolean;
  /** 이번 라운드에서 팟에 투입한 총 칩 수 */
  roundBet: number;
  /** 현재 베팅 단계(1차 또는 2차)에서 투입한 칩 수 */
  phaseBet: number;
  /** 현재 베팅 단계에서 액션 완료 여부 */
  actedInPhase: boolean;
  /** 라운드 시작 시 지급받은 초기 카드 3장 */
  initialHand: Card[];
  /** 공개 카드로 선택한 initialHand 인덱스 (0~2), 미선택 시 null */
  selectedRevealIndex: number | null;
  /** 전원 선택 완료 후 공개된 카드 ID */
  revealedCardId: string | null;
  /** Hit으로 받은 추가 공개 카드 */
  extraCards: Card[];
}

export type RoundWinReason =
  | "FOLD_WIN"
  | "SHOWDOWN_WIN"
  | "TIE_DRAW"
  | "ALL_BUST_DRAW";

export interface PlayerRoundResult {
  playerId: string;
  name: string;
  cards: Card[];
  sum: number;
  cardCount: number;
  isBust: boolean;
  folded: boolean;
  payout: number;
  isWinner: boolean;
}

export interface RoundSummary {
  round: number;
  limitNumber: number;
  pot: number;
  winReason: RoundWinReason;
  winnerIds: string[];
  /** 전원 포기 승리 시 승자가 자발적으로 비공개 패를 공개했는지 여부 */
  foldWinnerRevealed: boolean;
  results: PlayerRoundResult[];
}

export type ReactionKey = "joy" | "sad" | "angry" | "bleh" | "like";

export interface PlayerReaction {
  id: string;
  key: ReactionKey;
  emoji: string;
  label: string;
  timestamp: number;
}

export interface GameLogEntry {
  id: string;
  round: number;
  message: string;
  timestamp: number;
}

export interface PublicRoomSummary {
  code: string;
  title: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  startingChips: number;
  createdAt: number;
  updatedAt: number;
  /** 현재 대기실에 실시간 연결된 플레이어 맵 (Firebase onDisconnect로 자동 정리) */
  online?: Record<string, boolean>;
}

export interface RoomState {
  code: string;
  hostId: string;
  /** 공개방 여부 (true이면 메인 화면 공개방 목록에 표시) */
  isPublic: boolean;
  /** 공개방 제목 (빈 문자열이면 방장 닉네임 기준 기본 제목 표시) */
  title: string;
  createdAt: number;
  updatedAt: number;
  config: GameConfig;
  phase: GamePhase;
  round: number;
  ante: number;
  limitNumber: number | null;
  pot: number;
  currentBet: number;
  /** 게임 시작 시 무작위로 결정된 플레이어 순서 (playerId 목록) */
  seatOrder: string[];
  /** 현재 라운드 선 플레이어의 seatOrder 인덱스 */
  firstPlayerSeatIndex: number;
  /** 현재 턴인 플레이어 ID (동시 선택/로비/결과 단계에서는 null) */
  turnPlayerId: string | null;
  /** 현재 결정 턴 시작 시각 (ms, 60초 턴 제한 타이머 기준) */
  turnStartedAt: number | null;
  /** 남은 덱 */
  deck: Card[];
  /** 플레이어 맵 (playerId -> PlayerState) */
  players: Record<string, PlayerState>;
  /** 플레이어별 최근 이모지 리액션 */
  reactions: Record<string, PlayerReaction>;
  /** 직전 라운드 정산 요약 */
  roundSummary: RoundSummary | null;
  /** 최종 우승자 ID */
  championId: string | null;
  /** 최근 게임 로그 */
  logs: GameLogEntry[];
}

export type GameAction =
  | { type: "START_GAME" }
  | { type: "SELECT_REVEAL_CARD"; cardIndex: number }
  | { type: "BET_CALL" }
  | { type: "BET_RAISE"; raiseTo: number }
  | { type: "BET_FOLD" }
  | { type: "HIT" }
  | { type: "STAY" }
  | { type: "REVEAL_FOLD_WIN_HAND"; expectedRound?: number }
  | { type: "AUTO_ACT_DISCONNECTED"; targetPlayerId: string }
  | { type: "FORFEIT_DISCONNECTED"; targetPlayerId: string }
  | { type: "TURN_TIMEOUT"; expectedTurnStartedAt: number }
  | { type: "NEXT_ROUND"; expectedRound?: number }
  | { type: "RESET_TO_LOBBY" };
