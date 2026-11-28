"use client";

import { useSyncExternalStore } from "react";
import { useLocale } from "@/lib/i18n";

export const LATEST_UPDATE_VERSION = "v1.2";
const UPDATE_NOTICE_STORAGE_KEY = "hitstay_dismissed_update_version";
const UPDATE_NOTICE_EVENT = "hitstay-update-notice-change";

function readDismissedVersion(): string {
  if (typeof window === "undefined") return LATEST_UPDATE_VERSION;
  try {
    return window.localStorage.getItem(UPDATE_NOTICE_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function dismissLatestUpdateNotice(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      UPDATE_NOTICE_STORAGE_KEY,
      LATEST_UPDATE_VERSION
    );
  } catch {
    // 스토리지 접근 불가 환경 무시
  }
  window.dispatchEvent(new Event(UPDATE_NOTICE_EVENT));
}

function subscribeUpdateNotice(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === UPDATE_NOTICE_STORAGE_KEY) callback();
  };
  window.addEventListener(UPDATE_NOTICE_EVENT, callback);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(UPDATE_NOTICE_EVENT, callback);
    window.removeEventListener("storage", onStorage);
  };
}

export function useIsUpdateNoticeDismissed(): boolean {
  const dismissedVersion = useSyncExternalStore(
    subscribeUpdateNotice,
    readDismissedVersion,
    () => LATEST_UPDATE_VERSION
  );
  return dismissedVersion === LATEST_UPDATE_VERSION;
}

interface UpdateNoticeItem {
  badgeKo: string;
  badgeEn: string;
  titleKo: string;
  titleEn: string;
  descKo: string;
  descEn: string;
  highlight?: boolean;
}

const UPDATE_ITEMS: ReadonlyArray<UpdateNoticeItem> = [
  {
    badgeKo: "NEW",
    badgeEn: "NEW",
    titleKo: "결과창 전환 시간 설정 (3~15초 자동 / 방장 수동)",
    titleEn: "Customizable Result Screen Timing (3–15s Auto / Host Manual)",
    descKo:
      "방 생성 시 및 대기실에서 결과창 자동 전환 시간(3~15초)을 직접 설정하거나, 방장이 버튼을 눌러 다음 라운드로 넘기는 수동 모드를 선택할 수 있습니다.",
    descEn:
      "Choose an auto-advance timer (3–15s) or switch to Host Manual mode so friends can review round results at their own pace before advancing.",
    highlight: true,
  },
  {
    badgeKo: "매칭",
    badgeEn: "ROOMS",
    titleKo: "공개방 / 비공개방 & 실시간 공개방 리스트",
    titleEn: "Public / Private Rooms & Live Public Lobby List",
    descKo:
      "방 제목을 붙여 공개방을 열면 메인 화면 목록에 실시간 표시되어 누구나 바로 입장할 수 있고, 비공개방은 기존처럼 코드·초대 링크로 안전하게 즐길 수 있습니다.",
    descEn:
      "Create a Public Room with an optional title so anyone can join from the main screen, or keep it Private with invite codes and links.",
  },
  {
    badgeKo: "안정성",
    badgeEn: "FLOW",
    titleKo: "턴당 60초 제한 시간 & 연결 끊김 자동 처리",
    titleEn: "60s Turn Timer & Disconnect Protection",
    descKo:
      "턴당 60초 카운트다운과 함께, 탭 종료·연결 끊김 시 대기실 자동 정리 및 인게임 10초 자동 진행·30초 기권 탈락(방장 자동 위임 포함)으로 게임 멈춤을 방지합니다.",
    descEn:
      "Every turn now has a 60-second timer, plus automatic handling for disconnected players (lobby cleanup, 10s auto-act, 30s forfeit with host handover).",
  },
  {
    badgeKo: "편의성",
    badgeEn: "UX",
    titleKo: "폴드 승리 '내 패 공개하기' · 한/영 다국어 · 문의하기",
    titleEn: "Optional Hand Reveal · Korean/English Toggle · Contact",
    descKo:
      "전원 포기 승리 시 원하면 내 패를 공개할 수 있으며, hover 전 공개 카드 합계 표시, 베팅 버튼 한 줄 배치, 도움말 옆 한/영 전환 및 푸터 문의하기가 추가되었습니다.",
    descEn:
      "Optionally show your hand after a fold win, view your open-card sum before hovering, enjoy single-row betting buttons, switch Korean/English anytime, and send feedback from the footer.",
  },
];

interface UpdateNoticeModalProps {
  open: boolean;
  onClose: () => void;
  onDismissForever: () => void;
}

export function UpdateNoticeModal({
  open,
  onClose,
  onDismissForever,
}: UpdateNoticeModalProps) {
  const { isEn } = useLocale();

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-red-500/40 bg-gradient-to-b from-[#1f070c] via-[#12080a] to-black p-6 text-left shadow-[0_24px_60px_rgba(0,0,0,0.9)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-black tracking-wider text-white">
                UPDATE
              </span>
              <span className="font-mono text-[11px] font-semibold text-zinc-400">
                PATCH NOTES
              </span>
            </div>
            <h2 className="mt-1.5 text-xl font-black text-white">
              {isEn
                ? "What's New in Devil's Hits Stay"
                : "Devil's Hits Stay 업데이트 안내"}
            </h2>
            <p className="mt-1 text-xs text-zinc-400 break-keep">
              {isEn
                ? "Thank you for your feedback! Here's what's newly added."
                : "보내주신 소중한 의견을 반영해 더 쾌적하게 플레이할 수 있도록 개선했습니다."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-xl border border-white/15 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-white/10"
          >
            {isEn ? "Close" : "닫기"}
          </button>
        </div>

        <ul className="mt-4 space-y-2.5">
          {UPDATE_ITEMS.map((item) => (
            <li
              key={item.titleEn}
              className={`rounded-2xl border p-3.5 break-keep ${
                item.highlight
                  ? "border-red-500/45 bg-red-950/35"
                  : "border-white/10 bg-black/45"
              }`}
            >
              <div className="flex items-center gap-2">
                <span
                  className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${
                    item.highlight
                      ? "bg-red-600 text-white"
                      : "bg-white/10 text-red-300"
                  }`}
                >
                  {isEn ? item.badgeEn : item.badgeKo}
                </span>
                <h3 className="text-xs font-extrabold text-white sm:text-sm">
                  {isEn ? item.titleEn : item.titleKo}
                </h3>
              </div>
              <p className="mt-1.5 text-xs leading-5 text-zinc-300">
                {isEn ? item.descEn : item.descKo}
              </p>
            </li>
          ))}
        </ul>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={onDismissForever}
            className="rounded-xl border border-white/15 bg-black/50 px-3.5 py-2 text-xs font-semibold text-zinc-300 transition hover:bg-white/10"
          >
            {isEn ? "Don't show again" : "다시 보지 않기"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-red-600 px-5 py-2 text-xs font-extrabold text-white shadow transition hover:bg-red-500"
          >
            {isEn ? "Got it" : "확인"}
          </button>
        </div>
      </div>
    </div>
  );
}
