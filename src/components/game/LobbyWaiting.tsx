"use client";

import { useState } from "react";
import { LanguageToggle } from "@/components/LanguageToggle";
import { ReactionBar, ReactionBubble } from "@/components/game/ReactionUI";
import {
  RESULT_ADVANCE_MAX_SECONDS,
  RESULT_ADVANCE_MIN_SECONDS,
} from "@/lib/game-engine";
import { useLocale } from "@/lib/i18n";
import type { ConnectionMode } from "@/lib/room-service";
import type { ReactionKey, RoomState } from "@/types/game";

interface LobbyWaitingProps {
  room: RoomState;
  myPlayerId: string;
  connectionMode: ConnectionMode;
  busy: boolean;
  onStartGame: () => void;
  onUpdateStartingChips: (chips: number) => void;
  onUpdateResultAdvanceSeconds: (seconds: number) => void;
  onUpdateVisibility: (isPublic: boolean, title?: string) => void;
  onSendReaction: (key: ReactionKey) => void;
  onLeaveRoom: () => void;
  onOpenRules: () => void;
}

const CHIP_PRESETS = [20, 30, 50, 100];
const RESULT_ADVANCE_PRESETS = [3, 5, 10, 15];

export function LobbyWaiting({
  room,
  myPlayerId,
  connectionMode,
  busy,
  onStartGame,
  onUpdateStartingChips,
  onUpdateResultAdvanceSeconds,
  onUpdateVisibility,
  onSendReaction,
  onLeaveRoom,
  onOpenRules,
}: LobbyWaitingProps) {
  const { isEn } = useLocale();
  const [copiedType, setCopiedType] = useState<"code" | "link" | null>(null);
  const [customChips, setCustomChips] = useState(
    String(room.config.startingChips)
  );
  const [draftTitle, setDraftTitle] = useState<string | null>(null);
  const [draftResultSec, setDraftResultSec] = useState<number | null>(null);
  const titleInput = draftTitle ?? room.title;
  const currentResultSec = room.config.resultAdvanceSeconds;
  const isManualAdvance = currentResultSec === 0;
  const sliderResultSec =
    draftResultSec ?? (currentResultSec > 0 ? currentResultSec : 5);

  const isHost = room.hostId === myPlayerId;
  const players = Object.values(room.players).sort(
    (a, b) => a.joinedAt - b.joinedAt
  );
  const hostName = room.players[room.hostId]?.name ?? players[0]?.name ?? "";
  const displayTitle =
    room.title.trim() ||
    (isEn ? `${hostName}'s Room` : `${hostName}님의 방`);
  const canStart =
    isHost &&
    players.length >= room.config.minPlayers &&
    players.length <= room.config.maxPlayers;

  const copyText = async (text: string, type: "code" | "link") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2000);
    } catch {
      // 클립보드 권한이 막힌 환경에서는 무시
    }
  };

  const handleCopyLink = () => {
    const url = `${window.location.origin}/room?code=${room.code}`;
    void copyText(url, "link");
  };

  const handleApplyChips = (value: number) => {
    const safe = Math.max(5, Math.min(500, Math.floor(value)));
    setCustomChips(String(safe));
    onUpdateStartingChips(safe);
  };

  const handleApplyTitle = () => {
    const trimmed = titleInput.trim().slice(0, 30);
    setDraftTitle(null);
    onUpdateVisibility(room.isPublic, trimmed);
  };

  const handleApplyResultSec = (seconds: number) => {
    setDraftResultSec(null);
    if (seconds <= 0) {
      onUpdateResultAdvanceSeconds(0);
      return;
    }
    const safe = Math.max(
      RESULT_ADVANCE_MIN_SECONDS,
      Math.min(RESULT_ADVANCE_MAX_SECONDS, Math.floor(seconds))
    );
    onUpdateResultAdvanceSeconds(safe);
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-red-500/40 bg-red-950/60 text-lg text-red-400">
            ♠
          </span>
          <div>
            <h1 className="text-xl font-black text-white">
              Devil&apos;s <span className="text-red-500">Hits Stay</span>{" "}
              {isEn ? "Lobby" : "대기실"}
            </h1>
            <p className="text-xs text-zinc-400">
              {connectionMode === "firebase"
                ? isEn
                  ? "Connected to Firebase real-time sync"
                  : "Firebase 실시간 동기화 연결됨"
                : isEn
                  ? "Local multi-tab test mode (join with room code in another tab)"
                  : "로컬 멀티탭 테스트 모드 (같은 브라우저의 새 탭에서 방 코드로 입장 가능)"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenRules}
            className="rounded-xl border border-red-500/30 bg-red-600/15 px-3.5 py-2 text-xs font-semibold text-red-200 hover:bg-red-600/25"
          >
            {isEn ? "Help · Rules" : "도움말 · 룰"}
          </button>
          <LanguageToggle />
          <button
            type="button"
            onClick={onLeaveRoom}
            disabled={busy}
            className="rounded-xl border border-white/15 bg-black/50 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/10 disabled:opacity-50"
          >
            {isEn ? "Leave" : "방 나가기"}
          </button>
        </div>
      </div>

      {/* 방 코드 및 초대 링크 */}
      <div className="rounded-3xl border border-red-500/30 bg-gradient-to-br from-red-950/50 via-zinc-950 to-black p-6 shadow-2xl">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold uppercase tracking-widest text-red-400">
                ROOM CODE
              </p>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                  room.isPublic
                    ? "border border-red-500/45 bg-red-600/20 text-red-200"
                    : "border border-white/15 bg-white/10 text-zinc-200"
                }`}
              >
                {room.isPublic
                  ? isEn
                    ? "PUBLIC ROOM"
                    : "공개방"
                  : isEn
                    ? "PRIVATE ROOM"
                    : "비공개방"}
              </span>
            </div>
            {room.isPublic && (
              <p className="mt-1 text-sm font-bold text-zinc-100">
                {displayTitle}
              </p>
            )}
            <p className="mt-1 font-mono text-4xl font-black tracking-[0.22em] text-white">
              {room.code}
            </p>
            <p className="mt-2 text-xs text-zinc-300">
              {room.isPublic
                ? isEn
                  ? `Listed on the main Public Rooms list, or invite friends directly. (2–${room.config.maxPlayers} players)`
                  : `메인 공개방 리스트에 노출 중입니다. 코드나 초대 링크로도 초대할 수 있습니다. (2~${room.config.maxPlayers}명)`
                : isEn
                  ? `Private room — share the room code or invite link with friends to play together. (2–${room.config.maxPlayers} players)`
                  : `비공개방입니다. 친구에게 방 코드나 초대 링크를 공유해 초대하세요. (2~${room.config.maxPlayers}명)`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void copyText(room.code, "code")}
              className="rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/15"
            >
              {copiedType === "code"
                ? isEn
                  ? "Code Copied!"
                  : "코드 복사됨!"
                : isEn
                  ? "Copy Code"
                  : "코드 복사"}
            </button>
            <button
              type="button"
              onClick={handleCopyLink}
              className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white shadow hover:bg-red-500"
            >
              {copiedType === "link"
                ? isEn
                  ? "Invite Link Copied!"
                  : "초대 링크 복사됨!"
                : isEn
                  ? "Copy Invite Link"
                  : "초대 링크 복사"}
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* 참가자 목록 */}
        <div className="rounded-3xl border border-white/10 bg-zinc-950/70 p-6 lg:col-span-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white">
              {isEn
                ? `Players (${players.length} / ${room.config.maxPlayers})`
                : `참가자 (${players.length} / ${room.config.maxPlayers})`}
            </h2>
            <span className="text-xs text-zinc-400">
              {isEn
                ? "Seat order randomized on start"
                : "게임 시작 시 순서는 무작위 배정"}
            </span>
          </div>

          <div className="mt-4 space-y-2.5">
            {players.map((player, index) => {
              const isMe = player.id === myPlayerId;
              const isRoomHost = player.id === room.hostId;
              return (
                <div
                  key={player.id}
                  className={`flex items-center justify-between rounded-2xl border px-4 py-3 ${
                    isMe
                      ? "border-red-500/50 bg-red-600/15"
                      : "border-white/10 bg-black/45"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 font-mono text-xs font-bold text-zinc-200">
                      {index + 1}
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white">
                          {player.name}
                        </span>
                        {isMe && (
                          <span className="rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white">
                            {isEn ? "You" : "나"}
                          </span>
                        )}
                        {isRoomHost && (
                          <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-bold text-zinc-950">
                            {isEn ? "Host" : "방장"}
                          </span>
                        )}
                        <ReactionBubble
                          reaction={room.reactions[player.id]}
                          position="inline"
                        />
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <span className="font-mono text-zinc-300">
                      {isEn
                        ? `${room.config.startingChips} chips`
                        : `${room.config.startingChips} 칩`}
                    </span>
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        player.connected ? "bg-red-500" : "bg-zinc-600"
                      }`}
                      title={
                        player.connected
                          ? isEn
                            ? "Online"
                            : "접속 중"
                          : isEn
                            ? "Offline"
                            : "오프라인"
                      }
                    />
                  </div>
                </div>
              );
            })}

            {Array.from({
              length: Math.max(0, room.config.maxPlayers - players.length),
            }).map((_, idx) => (
              <div
                key={`empty-${idx}`}
                className="flex items-center justify-center rounded-2xl border border-dashed border-white/10 py-3 text-xs text-zinc-500"
              >
                {isEn
                  ? "Empty Seat (Waiting for player)"
                  : "빈 좌석 (참가자 대기 중)"}
              </div>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4">
            <span className="text-xs font-semibold text-zinc-400">
              {isEn ? "Reactions" : "이모지 소통"}
            </span>
            <ReactionBar onSelect={onSendReaction} />
          </div>
        </div>

        {/* 게임 설정 & 시작 */}
        <div className="flex flex-col justify-between rounded-3xl border border-white/10 bg-zinc-950/70 p-6 lg:col-span-2">
          <div>
            <h2 className="text-base font-bold text-white">
              {isEn ? "Game Settings" : "게임 설정"}
            </h2>
            <div className="mt-4 space-y-4 text-sm">
              {/* 공개방 / 비공개방 전환 */}
              <div>
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-zinc-300">
                    {isEn ? "Room Visibility" : "방 공개 설정"}
                  </p>
                  <span className="text-xs font-bold text-red-300">
                    {room.isPublic
                      ? isEn
                        ? "Public"
                        : "공개방"
                      : isEn
                        ? "Private"
                        : "비공개방"}
                  </span>
                </div>
                {isHost && (
                  <div className="mt-2 space-y-2">
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled={busy || room.isPublic}
                        onClick={() =>
                          onUpdateVisibility(true, titleInput.trim())
                        }
                        className={`rounded-xl py-1.5 text-xs font-bold transition ${
                          room.isPublic
                            ? "bg-red-600 text-white"
                            : "border border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10"
                        } disabled:cursor-default`}
                      >
                        {isEn ? "Public" : "공개방"}
                      </button>
                      <button
                        type="button"
                        disabled={busy || !room.isPublic}
                        onClick={() => onUpdateVisibility(false)}
                        className={`rounded-xl py-1.5 text-xs font-bold transition ${
                          !room.isPublic
                            ? "bg-zinc-100 text-zinc-950"
                            : "border border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10"
                        } disabled:cursor-default`}
                      >
                        {isEn ? "Private" : "비공개방"}
                      </button>
                    </div>

                    {room.isPublic && (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          maxLength={30}
                          value={titleInput}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          placeholder={
                            isEn
                              ? `${hostName}'s Room`
                              : `${hostName}님의 방`
                          }
                          className="w-full rounded-xl border border-white/15 bg-black/60 px-3 py-1.5 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-red-500"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleApplyTitle}
                          className="shrink-0 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/15"
                        >
                          {isEn ? "Save" : "저장"}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <p className="text-xs font-semibold text-zinc-300">
                  {isEn ? "Starting Chips per Player" : "플레이어당 시작 칩"}
                </p>
                <p className="mt-1 text-2xl font-extrabold text-amber-300">
                  {isEn
                    ? `${room.config.startingChips} Chips`
                    : `${room.config.startingChips} 칩`}
                </p>
                {isHost && (
                  <div className="mt-3 space-y-2">
                    <div className="flex flex-wrap gap-1.5">
                      {CHIP_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          disabled={busy}
                          onClick={() => handleApplyChips(preset)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                            room.config.startingChips === preset
                              ? "bg-red-600 text-white"
                              : "border border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10"
                          }`}
                        >
                          {isEn ? `${preset}` : `${preset}칩`}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={5}
                        max={500}
                        value={customChips}
                        onChange={(e) => setCustomChips(e.target.value)}
                        className="w-full rounded-xl border border-white/15 bg-black/60 px-3 py-1.5 text-xs text-white outline-none focus:border-red-500"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleApplyChips(Number(customChips))}
                        className="shrink-0 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/15"
                      >
                        {isEn ? "Apply" : "적용"}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* 결과창 다음 라운드 전환 설정 */}
              <div>
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-zinc-300">
                    {isEn ? "Result Screen Advance" : "결과창 전환 방식"}
                  </p>
                  <span className="text-xs font-bold text-amber-300">
                    {isManualAdvance
                      ? isEn
                        ? "Host Manual"
                        : "방장 수동 진행"
                      : isEn
                        ? `Auto (${currentResultSec}s)`
                        : `${currentResultSec}초 후 자동`}
                  </span>
                </div>
                {isHost && (
                  <div className="mt-2 space-y-2">
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled={busy || !isManualAdvance}
                        onClick={() => handleApplyResultSec(sliderResultSec)}
                        className={`rounded-xl py-1.5 text-xs font-bold transition ${
                          !isManualAdvance
                            ? "bg-red-600 text-white"
                            : "border border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10"
                        } disabled:cursor-default`}
                      >
                        {isEn ? "Auto (3–15s)" : "자동 (3~15초)"}
                      </button>
                      <button
                        type="button"
                        disabled={busy || isManualAdvance}
                        onClick={() => handleApplyResultSec(0)}
                        className={`rounded-xl py-1.5 text-xs font-bold transition ${
                          isManualAdvance
                            ? "bg-zinc-100 text-zinc-950"
                            : "border border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10"
                        } disabled:cursor-default`}
                      >
                        {isEn ? "Host Manual" : "방장 수동"}
                      </button>
                    </div>

                    {!isManualAdvance && (
                      <>
                        <div className="flex flex-wrap gap-1.5">
                          {RESULT_ADVANCE_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              disabled={busy}
                              onClick={() => handleApplyResultSec(preset)}
                              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                                currentResultSec === preset
                                  ? "bg-red-600 text-white"
                                  : "border border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10"
                              }`}
                            >
                              {isEn ? `${preset}s` : `${preset}초`}
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={RESULT_ADVANCE_MIN_SECONDS}
                            max={RESULT_ADVANCE_MAX_SECONDS}
                            value={sliderResultSec}
                            onChange={(e) =>
                              setDraftResultSec(Number(e.target.value))
                            }
                            className="min-w-0 flex-1 accent-red-500"
                          />
                          <span className="w-10 text-center font-mono text-xs font-bold text-white">
                            {isEn ? `${sliderResultSec}s` : `${sliderResultSec}초`}
                          </span>
                          <button
                            type="button"
                            disabled={busy || sliderResultSec === currentResultSec}
                            onClick={() => handleApplyResultSec(sliderResultSec)}
                            className="shrink-0 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/15 disabled:opacity-40"
                          >
                            {isEn ? "Apply" : "적용"}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-1.5 rounded-2xl border border-white/10 bg-black/50 p-3.5 text-xs text-zinc-300">
                {isEn ? (
                  <>
                    <p>• Ante: 1 chip (+1 every 10 rounds)</p>
                    <p>• Limit Number: 5–12 each round (d8 die)</p>
                    <p>• Deck: 35 cards (reshuffled every round)</p>
                    <p>
                      • Next Round:{" "}
                      {isManualAdvance
                        ? "Host clicks button"
                        : `Auto after ${currentResultSec}s`}
                    </p>
                  </>
                ) : (
                  <>
                    <p>• 기본 베팅: 1칩 (10라운드마다 +1 증가)</p>
                    <p>• 한계 숫자: 매 라운드 5~12 (8면 주사위)</p>
                    <p>• 카드 덱: 총 35장 (매 라운드 재셔플)</p>
                    <p>
                      • 결과창 전환:{" "}
                      {isManualAdvance
                        ? "방장이 버튼 클릭 시 진행"
                        : `${currentResultSec}초 후 자동 진행`}
                    </p>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="mt-6">
            {isHost ? (
              <button
                type="button"
                disabled={!canStart || busy}
                onClick={onStartGame}
                className="w-full rounded-2xl bg-gradient-to-r from-red-600 to-rose-600 py-3.5 text-base font-extrabold text-white shadow-[0_8px_24px_rgba(220,38,38,0.4)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {players.length < room.config.minPlayers
                  ? isEn
                    ? `Need at least ${room.config.minPlayers} players (${players.length}/${room.config.minPlayers})`
                    : `최소 ${room.config.minPlayers}명 필요 (${players.length}/${room.config.minPlayers})`
                  : isEn
                    ? "Start Game"
                    : "게임 시작하기"}
              </button>
            ) : (
              <div className="rounded-2xl border border-white/10 bg-black/45 py-3.5 text-center text-sm font-medium text-zinc-300">
                {isEn
                  ? "Waiting for host to start the game..."
                  : "방장이 게임을 시작할 때까지 대기 중..."}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
