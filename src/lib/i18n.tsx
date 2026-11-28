"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { ReactionKey } from "@/types/game";

export type Locale = "ko" | "en";

const LOCALE_STORAGE_KEY = "hitstay_locale";
const LOCALE_EVENT = "hitstay-locale-change";

function readStoredLocale(): Locale {
  if (typeof window === "undefined") return "ko";
  try {
    const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    return saved === "en" ? "en" : "ko";
  } catch {
    return "ko";
  }
}

export function setAppLocale(next: Locale): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
  } catch {
    // 스토리지 접근 불가 환경 무시
  }
  window.dispatchEvent(new Event(LOCALE_EVENT));
}

function subscribeLocale(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === LOCALE_STORAGE_KEY) {
      callback();
    }
  };
  window.addEventListener(LOCALE_EVENT, callback);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(LOCALE_EVENT, callback);
    window.removeEventListener("storage", onStorage);
  };
}

export function useLocale() {
  const locale = useSyncExternalStore<Locale>(
    subscribeLocale,
    readStoredLocale,
    () => "ko"
  );

  const toggleLocale = () => {
    setAppLocale(locale === "ko" ? "en" : "ko");
  };

  return {
    locale,
    isEn: locale === "en",
    setLocale: setAppLocale,
    toggleLocale,
  };
}

export function LocaleSync() {
  const { locale } = useLocale();

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  return null;
}

export const REACTION_LABELS: Record<Locale, Record<ReactionKey, string>> = {
  ko: {
    joy: "기쁨",
    sad: "슬픔",
    angry: "화남",
    bleh: "메롱",
    like: "좋아요",
  },
  en: {
    joy: "Joy",
    sad: "Sad",
    angry: "Angry",
    bleh: "Tease",
    like: "Like",
  },
};

const EXACT_ERROR_EN: Record<string, string> = {
  "닉네임을 입력해 주세요.": "Please enter your nickname.",
  "닉네임을 먼저 입력해 주세요.": "Please enter your nickname first.",
  "방 코드를 입력해 주세요.": "Please enter a room code.",
  "입장할 방 코드를 입력해 주세요.": "Please enter a room code to join.",
  "존재하지 않는 방 코드입니다.": "Room code not found.",
  "이미 게임이 진행 중인 방입니다.": "A game is already in progress in this room.",
  "방을 찾을 수 없습니다.": "Room not found.",
  "방 정보를 찾을 수 없습니다.": "Room information not found.",
  "방 코드를 생성하지 못했습니다. 다시 시도해 주세요.":
    "Could not generate a room code. Please try again.",
  "대기실에서만 시작 칩을 변경할 수 있습니다.":
    "Starting chips can only be changed in the lobby.",
  "방장만 시작 칩을 변경할 수 있습니다.":
    "Only the host can change starting chips.",
  "대기실에서만 결과창 전환 설정을 변경할 수 있습니다.":
    "Result screen timing can only be changed in the lobby.",
  "방장만 결과창 전환 설정을 변경할 수 있습니다.":
    "Only the host can change result screen timing.",
  "방장만 다음 라운드를 시작할 수 있습니다.":
    "Only the host can start the next round.",
  "대기실에서만 방 공개 설정을 변경할 수 있습니다.":
    "Room visibility can only be changed in the lobby.",
  "방장만 방 공개 설정을 변경할 수 있습니다.":
    "Only the host can change room visibility.",
  "요청 처리에 실패했습니다.": "Failed to process the request.",
  "대기실 상태에서만 게임을 시작할 수 있습니다.":
    "The game can only be started from the lobby.",
  "방장만 게임을 시작할 수 있습니다.": "Only the host can start the game.",
  "현재는 공개 카드를 선택하는 단계가 아닙니다.":
    "It is not the card reveal phase right now.",
  "라운드에 참여 중인 플레이어가 아닙니다.":
    "You are not an active player in this round.",
  "이미 공개할 카드를 선택했습니다.": "You have already chosen your reveal card.",
  "올바른 카드를 선택해 주세요.": "Please select a valid card.",
  "현재는 베팅 단계가 아닙니다.": "It is not a betting phase right now.",
  "현재 본인의 베팅 차례가 아닙니다.": "It is not your turn to bet.",
  "베팅할 수 없는 플레이어입니다.": "You cannot bet in your current state.",
  "보유 칩이 부족합니다.": "Not enough chips.",
  "현재는 Hit / Stay 단계가 아닙니다.": "It is not the Hit / Stay phase right now.",
  "현재 본인의 차례가 아닙니다.": "It is not your turn.",
  "Hit 또는 Stay를 선택할 수 없는 상태입니다.":
    "You cannot choose Hit or Stay right now.",
  "남은 추가 카드가 없습니다.": "No extra cards left in the deck.",
  "라운드 결과 확인 단계에서만 패를 공개할 수 있습니다.":
    "Hands can only be revealed during the round result phase.",
  "이미 다음 라운드로 진행되었습니다.": "Already moved to the next round.",
  "전원 포기 승리 시에만 패 공개를 선택할 수 있습니다.":
    "Optional hand reveal is only available on a fold victory.",
  "해당 라운드의 승리 플레이어만 패를 공개할 수 있습니다.":
    "Only the round winner can reveal their hand.",
  "플레이어 정보를 찾을 수 없습니다.": "Player information not found.",
  "라운드 결과 확인 단계에서만 다음으로 진행할 수 있습니다.":
    "Can only advance from the round result phase.",
  "방에 참여 중인 플레이어만 진행할 수 있습니다.":
    "Only room participants can advance the round.",
  "방장만 대기실로 초기화할 수 있습니다.":
    "Only the host can reset to the lobby.",
};

export function localizeError(message: string, locale: Locale): string {
  if (locale === "ko") return message;
  const exact = EXACT_ERROR_EN[message];
  if (exact) return exact;

  let m = message.match(/^방 정원\((\d+)명\)이 가득 찼습니다\.$/);
  if (m) return `Room is full (max ${m[1]} players).`;

  m = message.match(/^최소 (\d+)명 이상 모여야 게임을 시작할 수 있습니다\.$/);
  if (m) return `At least ${m[1]} players are required to start.`;

  m = message.match(/^최대 (\d+)명까지만 참여할 수 있습니다\.$/);
  if (m) return `Up to ${m[1]} players can join.`;

  m = message.match(/^레이즈는 현재 베팅\((\d+)칩\)보다 커야 합니다\.$/);
  if (m) return `Raise must be greater than the current bet (${m[1]} chips).`;

  m = message.match(/^최대 레이즈 한도\((\d+)칩\)를 초과할 수 없습니다\.$/);
  if (m) return `Cannot exceed the max raise limit (${m[1]} chips).`;

  return message;
}

const EXACT_LOG_EN: Record<string, string> = {
  "보유 칩이 0개인 참여자가 있어 1차 베팅을 생략하고 Hit/Stay로 이동합니다.":
    "A player has 0 chips — skipping Betting 1 to Hit / Stay.",
  "보유 칩이 0개인 참여자가 있어 2차 베팅을 생략하고 카드를 공개합니다.":
    "A player has 0 chips — skipping Betting 2 to Showdown.",
  "1차 베팅을 시작합니다.": "Betting 1 started.",
  "2차 베팅을 시작합니다.": "Betting 2 started.",
  "추가 카드가 남아 있지 않아 2차 베팅으로 이동합니다.":
    "No extra cards left — moving to Betting 2.",
  "추가 카드 단계(Hit / Stay)를 시작합니다.": "Hit / Stay phase started.",
  "모든 플레이어의 1장 공개 카드가 일괄 공개되었습니다.":
    "All players' chosen cards were revealed simultaneously.",
  "추가 카드가 모두 소진되었습니다.": "Extra card deck is empty.",
  "모든 참여자가 Stay를 선택했습니다.": "All players chose Stay.",
  "새 게임을 위해 대기실로 돌아왔습니다.": "Returned to the lobby for a new game.",
};

export function localizeGameLog(message: string, locale: Locale): string {
  if (locale === "ko") return message;
  const exact = EXACT_LOG_EN[message];
  if (exact) return exact;

  let m = message.match(/^(.+)님이 방을 생성했습니다\. \(시작 칩 (\d+)개\)$/);
  if (m) return `${m[1]} created the room. (Starting chips: ${m[2]})`;

  m = message.match(/^(.+)님이 방에 입장했습니다\.$/);
  if (m) return `${m[1]} joined the room.`;

  m = message.match(/^(.+)님이 대기실에서 나갔습니다\.$/);
  if (m) return `${m[1]} left the lobby.`;

  m = message.match(/^(.+)님이 연결이 끊어져 대기실에서 퇴장했습니다\.$/);
  if (m) return `${m[1]} disconnected and left the lobby.`;

  m = message.match(
    /^(.+)님이 연결이 끊겨 1장 공개 카드를 자동 선택했습니다\.$/
  );
  if (m) return `${m[1]} disconnected — auto-selected 1 card to reveal.`;

  m = message.match(/^(.+)님이 연결이 끊겨 자동 포기 처리되었습니다\.$/);
  if (m) return `${m[1]} disconnected — auto-folded.`;

  m = message.match(/^(.+)님이 연결이 끊겨 자동 Stay 처리되었습니다\.$/);
  if (m) return `${m[1]} disconnected — auto-stayed.`;

  m = message.match(/^(.+)님이 30초 이상 미복귀하여 기권 탈락했습니다\.$/);
  if (m) return `${m[1]} forfeited after being offline for 30s.`;

  m = message.match(
    /^시간 초과로 (.+)님의 1장 공개 카드가 자동 선택되었습니다\.$/
  );
  if (m) return `Time's up — ${m[1]}'s reveal card was auto-selected.`;

  m = message.match(/^시간 초과로 (.+)님이 자동 체크\(0칩\) 처리되었습니다\.$/);
  if (m) return `Time's up — ${m[1]} auto-checked (0).`;

  m = message.match(/^시간 초과로 (.+)님이 자동 포기 처리되었습니다\.$/);
  if (m) return `Time's up — ${m[1]} auto-folded.`;

  m = message.match(/^시간 초과로 (.+)님이 자동 Stay 처리되었습니다\.$/);
  if (m) return `Time's up — ${m[1]} auto-stayed.`;

  m = message.match(/^플레이어 순서가 결정되었습니다: (.+)$/);
  if (m) return `Seat order set: ${m[1]}`;

  m = message.match(
    /^\[라운드 (\d+)\] 선: (.+) \| 기본 베팅 (\d+)칩 \| 한계 숫자 (\d+)$/
  );
  if (m)
    return `[Round ${m[1]}] 1st: ${m[2]} | Ante ${m[3]} | Limit ${m[4]}`;

  m = message.match(/^(.+)님이 포기했습니다\.$/);
  if (m) return `${m[1]} folded.`;

  m = message.match(/^(.+)님이 체크\(0칩\)했습니다\.$/);
  if (m) return `${m[1]} checked (0).`;

  m = message.match(
    /^(.+)님이 (\d+)칩 콜했습니다\. \(이번 베팅 (\d+)칩\)$/
  );
  if (m) return `${m[1]} called ${m[2]} chips (bet: ${m[3]}).`;

  m = message.match(/^(.+)님이 (\d+)칩으로 레이즈했습니다\. \(\+(\d+)칩\)$/);
  if (m) return `${m[1]} raised to ${m[2]} chips (+${m[3]}).`;

  m = message.match(/^(.+)님이 Hit을 선택해 \[(-?\d+)\] 카드를 공개했습니다\.$/);
  if (m) return `${m[1]} chose Hit and revealed [${m[2]}].`;

  m = message.match(/^(.+)님이 Stay를 선택했습니다\.$/);
  if (m) return `${m[1]} chose Stay.`;

  m = message.match(/^(.+)님이 칩을 모두 잃어 탈락했습니다\.$/);
  if (m) return `${m[1]} ran out of chips and was eliminated.`;

  m = message.match(
    /^다른 플레이어가 모두 포기하여 (.+)님이 (\d+)칩을 획득했습니다\.$/
  );
  if (m) return `All others folded — ${m[1]} won ${m[2]} chips.`;

  m = message.match(
    /^모든 참여자가 한계 숫자\((\d+)\)를 초과해 무승부! \((.+) 분배\)$/
  );
  if (m) return `All players busted over ${m[1]}! Pot split among ${m[2]}.`;

  m = message.match(/^동점으로 무승부! (.+)님이 (\d+)칩을 나눠 가졌습니다\.$/);
  if (m) return `Tie draw! ${m[1]} split ${m[2]} chips.`;

  m = message.match(/^(.+)님이 쇼다운에서 승리해 (\d+)칩을 획득했습니다!$/);
  if (m) return `${m[1]} won the showdown for ${m[2]} chips!`;

  m = message.match(
    /^(.+)님이 승리 패를 공개했습니다! \((.+) · 합 (-?\d+)(, 버스트)?\)$/
  );
  if (m)
    return `${m[1]} revealed their winning hand! (${m[2]} · Sum ${m[3]}${
      m[4] ? ", Bust" : ""
    })`;

  m = message.match(/^게임 종료! 최종 우승자는 (.+)님입니다!$/);
  if (m) return `Game Over! Final Champion: ${m[1]}!`;

  return message;
}
