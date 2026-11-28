"use client";

import { Suspense, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { LanguageToggle } from "@/components/LanguageToggle";
import { DeckGuideModal } from "@/components/game/DeckGuideModal";
import { GameTable } from "@/components/game/GameTable";
import { LobbyWaiting } from "@/components/game/LobbyWaiting";
import { trackAnalyticsEvent } from "@/lib/firebase";
import { localizeError, useLocale } from "@/lib/i18n";
import {
  getOrCreatePlayerId,
  getSavedPlayerName,
  savePlayerName,
} from "@/lib/player-session";
import {
  attachPresence,
  attachPublicLobbyPresence,
  dispatchGameAction,
  getConnectionMode,
  joinRoom,
  leaveRoom,
  normalizeRoomCode,
  pruneDisconnectedLobbyPlayers,
  sendPlayerReaction,
  subscribeRoom,
  updateResultAdvanceSeconds,
  updateRoomVisibility,
  updateStartingChips,
} from "@/lib/room-service";
import type { CardValue, GameAction, ReactionKey, RoomState } from "@/types/game";

const emptySubscribe = () => () => {};

function RoomContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { locale, isEn } = useLocale();
  const code = normalizeRoomCode(searchParams.get("code") ?? "");

  const myPlayerId = useSyncExternalStore(
    emptySubscribe,
    getOrCreatePlayerId,
    () => ""
  );
  const savedName = useSyncExternalStore(
    emptySubscribe,
    getSavedPlayerName,
    () => ""
  );
  const [draftJoinName, setDraftJoinName] = useState<string | null>(null);
  const joinName = draftJoinName ?? savedName;
  const connectionMode = getConnectionMode();

  const [room, setRoom] = useState<RoomState | null>(null);
  const [loadedCode, setLoadedCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);

  const loading = Boolean(code) && loadedCode !== code;

  useEffect(() => {
    if (!code) {
      return;
    }

    const unsubscribe = subscribeRoom(
      code,
      (nextRoom) => {
        setRoom(nextRoom);
        setLoadedCode(code);
      },
      (err) => {
        setError(err.message);
        setLoadedCode(code);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [code]);

  const isJoined = Boolean(room && myPlayerId && room.players[myPlayerId]);

  useEffect(() => {
    if (!code || !myPlayerId || !isJoined) return;
    return attachPresence(code, myPlayerId);
  }, [code, myPlayerId, isJoined]);

  const isPublicLobby = Boolean(
    isJoined && room?.phase === "LOBBY" && room?.isPublic
  );

  useEffect(() => {
    if (!code || !myPlayerId || !isPublicLobby) return;
    return attachPublicLobbyPresence(code, myPlayerId);
  }, [code, myPlayerId, isPublicLobby]);

  const offlineLobbySignature = useMemo(() => {
    if (!room || room.phase !== "LOBBY" || !isJoined) return "";
    return Object.values(room.players)
      .filter((p) => !p.connected && p.id !== myPlayerId)
      .map((p) => p.id)
      .sort()
      .join(",");
  }, [room, isJoined, myPlayerId]);

  useEffect(() => {
    if (!code || !offlineLobbySignature) return;
    // 새로고침(F5) 재접속 여유를 5초 준 뒤 여전히 오프라인인 대기실 참가자를 자동 퇴장 처리
    const timerId = window.setTimeout(() => {
      void pruneDisconnectedLobbyPlayers(code);
    }, 5000);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [code, offlineLobbySignature]);

  const visibleCardCounts = useMemo(() => {
    if (!room || room.phase === "LOBBY") return undefined;
    const counts: Partial<Record<CardValue, number>> = {};
    const isEndPhase =
      room.phase === "ROUND_RESULT" || room.phase === "GAME_OVER";
    const isFoldWin = room.roundSummary?.winReason === "FOLD_WIN";
    const showAllShowdown = isEndPhase && !isFoldWin;
    const foldWinnerRevealed = Boolean(
      isEndPhase && isFoldWin && room.roundSummary?.foldWinnerRevealed
    );

    for (const player of Object.values(room.players)) {
      if (player.eliminated) continue;
      const shouldRevealPlayerAll =
        (showAllShowdown && !player.folded) ||
        (foldWinnerRevealed &&
          Boolean(room.roundSummary?.winnerIds.includes(player.id)));
      if (shouldRevealPlayerAll) {
        for (const c of [...player.initialHand, ...player.extraCards]) {
          counts[c.value] = (counts[c.value] ?? 0) + 1;
        }
      } else {
        for (const c of player.initialHand) {
          if (c.id === player.revealedCardId) {
            counts[c.value] = (counts[c.value] ?? 0) + 1;
          }
        }
        for (const c of player.extraCards) {
          counts[c.value] = (counts[c.value] ?? 0) + 1;
        }
      }
    }
    return counts;
  }, [room]);

  const handleAction = async (action: GameAction) => {
    if (!code || !myPlayerId) return;
    setError(null);
    try {
      setBusy(true);
      await dispatchGameAction({
        code,
        actorId: myPlayerId,
        action,
      });
      if (action.type === "START_GAME" && room) {
        trackAnalyticsEvent("game_start", {
          player_count: Object.keys(room.players).length,
          starting_chips: room.config.startingChips,
        });
      }
    } catch (err) {
      if (action.type === "REVEAL_FOLD_WIN_HAND") {
        // 3초 자동 라운드 전환과 겹쳐 이미 다음 라운드로 넘어간 경우 오류 배너를 띄우지 않음
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? "Could not process the request."
            : "요청을 처리하지 못했습니다."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateChips = async (chips: number) => {
    if (!code || !myPlayerId) return;
    setError(null);
    try {
      setBusy(true);
      await updateStartingChips({
        code,
        actorId: myPlayerId,
        startingChips: chips,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? "Could not update starting chips."
            : "시작 칩을 변경하지 못했습니다."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateResultAdvanceSeconds = async (seconds: number) => {
    if (!code || !myPlayerId) return;
    setError(null);
    try {
      setBusy(true);
      await updateResultAdvanceSeconds({
        code,
        actorId: myPlayerId,
        resultAdvanceSeconds: seconds,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? "Could not update result screen timing."
            : "결과창 전환 설정을 변경하지 못했습니다."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateVisibility = async (isPublic: boolean, title?: string) => {
    if (!code || !myPlayerId) return;
    setError(null);
    try {
      setBusy(true);
      await updateRoomVisibility({
        code,
        actorId: myPlayerId,
        isPublic,
        title,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? "Could not update room visibility."
            : "방 공개 설정을 변경하지 못했습니다."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSilentAction = (action: GameAction) => {
    if (!code || !myPlayerId) return;
    void dispatchGameAction({
      code,
      actorId: myPlayerId,
      action,
    }).catch(() => {
      // 동시 자동 처리로 이미 상태가 전환된 경우 무시
    });
  };

  const handleAutoNextRound = (expectedRound: number) => {
    handleSilentAction({ type: "NEXT_ROUND", expectedRound });
  };

  const handleSendReaction = (key: ReactionKey) => {
    if (!code || !myPlayerId) return;
    trackAnalyticsEvent("send_reaction", { reaction_key: key });
    void sendPlayerReaction({
      code,
      playerId: myPlayerId,
      key,
    }).catch(() => {});
  };

  const handleLeaveRoom = async () => {
    if (!code || !myPlayerId) {
      router.push("/");
      return;
    }
    try {
      setBusy(true);
      await leaveRoom({ code, playerId: myPlayerId });
    } finally {
      router.push("/");
    }
  };

  const handleDirectJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code || !myPlayerId) return;
    const trimmed = joinName.trim();
    if (!trimmed) {
      setError("닉네임을 입력해 주세요.");
      return;
    }

    setError(null);
    try {
      setBusy(true);
      savePlayerName(trimmed);
      await joinRoom({
        code,
        playerId: myPlayerId,
        playerName: trimmed,
      });
      trackAnalyticsEvent("room_join", { entry_method: "invite_link" });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? "Failed to join the room."
            : "방 입장에 실패했습니다."
      );
    } finally {
      setBusy(false);
    }
  };

  if (!code) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-4 text-center">
        <p className="text-lg font-bold text-white">
          {isEn ? "Invalid room code." : "유효한 방 코드가 없습니다."}
        </p>
        <Link
          href="/"
          className="mt-4 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-red-500"
        >
          {isEn ? "Back to Lobby" : "로비로 이동"}
        </Link>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-4 text-center">
        <p className="text-sm font-medium text-zinc-300">
          {isEn
            ? `Loading room (${code})...`
            : `방(${code}) 정보를 불러오는 중...`}
        </p>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-4 text-center">
        <div className="max-w-md rounded-3xl border border-red-500/20 bg-zinc-950/80 p-8">
          <h1 className="text-xl font-extrabold text-white">
            {isEn ? "Room Not Found" : "방을 찾을 수 없습니다"}
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            {isEn ? (
              <>
                Room code <span className="font-mono text-white">{code}</span>{" "}
                does not exist or has already ended.
              </>
            ) : (
              <>
                방 코드 <span className="font-mono text-white">{code}</span>가
                존재하지 않거나 이미 종료되었습니다.
              </>
            )}
          </p>
          <Link
            href="/"
            className="mt-6 inline-block rounded-xl bg-red-600 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-red-500"
          >
            {isEn ? "Back to Main Lobby" : "메인 로비로 돌아가기"}
          </Link>
        </div>
      </div>
    );
  }

  if (!isJoined) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-4">
        <form
          onSubmit={handleDirectJoin}
          className="w-full max-w-md rounded-3xl border border-red-500/25 bg-zinc-950/85 p-7 shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono text-xs font-bold tracking-widest text-red-400">
              ROOM {room.code}
            </p>
            <LanguageToggle compact />
          </div>
          <h1 className="mt-1 text-2xl font-extrabold text-white">
            {isEn ? "Join Devil's Hits Stay" : "Devil's Hits Stay 방 입장"}
          </h1>
          <p className="mt-1 text-xs text-zinc-400">
            {isEn
              ? `${Object.keys(room.players).length} / ${room.config.maxPlayers} players · Starting chips: ${room.config.startingChips}`
              : `현재 ${Object.keys(room.players).length} / ${room.config.maxPlayers}명 참여 중 · 시작 칩 ${room.config.startingChips}개`}
          </p>

          <label
            htmlFor="direct-join-name"
            className="mt-5 block text-xs font-semibold text-zinc-300"
          >
            {isEn ? "Nickname" : "닉네임"}
          </label>
          <input
            id="direct-join-name"
            type="text"
            maxLength={16}
            placeholder={
              isEn
                ? "Enter your display name"
                : "사용할 닉네임을 입력하세요"
            }
            value={joinName}
            onChange={(e) => setDraftJoinName(e.target.value)}
            className="mt-2 w-full rounded-xl border border-white/15 bg-black/55 px-4 py-3 text-sm text-white outline-none focus:border-red-500"
          />

          {error && (
            <p className="mt-3 rounded-xl border border-red-500/40 bg-red-600/20 px-3 py-2 text-xs text-red-200">
              {localizeError(error, locale)}
            </p>
          )}

          <div className="mt-5 flex gap-2">
            <button
              type="submit"
              disabled={busy || room.phase !== "LOBBY"}
              className="flex-1 rounded-xl bg-red-600 py-3 text-sm font-extrabold text-white hover:bg-red-500 disabled:opacity-45"
            >
              {room.phase !== "LOBBY"
                ? isEn
                  ? "Game in Progress"
                  : "이미 게임 진행 중"
                : busy
                  ? isEn
                    ? "Joining..."
                    : "입장 중..."
                  : isEn
                    ? "Join Room"
                    : "입장하기"}
            </button>
            <Link
              href="/"
              className="rounded-xl border border-white/15 px-4 py-3 text-sm font-semibold text-zinc-200 hover:bg-white/10"
            >
              {isEn ? "Cancel" : "취소"}
            </Link>
          </div>
        </form>
      </div>
    );
  }

  return (
    <>
      {error && (
        <div className="mx-auto mt-3 w-full max-w-5xl px-4">
          <div className="flex items-center justify-between rounded-2xl border border-red-500/45 bg-red-600/20 px-4 py-2.5 text-sm text-red-200">
            <span>{localizeError(error, locale)}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="ml-3 text-xs font-bold text-red-100 underline"
            >
              {isEn ? "Close" : "닫기"}
            </button>
          </div>
        </div>
      )}

      {room.phase === "LOBBY" ? (
        <LobbyWaiting
          room={room}
          myPlayerId={myPlayerId}
          connectionMode={connectionMode}
          busy={busy}
          onStartGame={() => void handleAction({ type: "START_GAME" })}
          onUpdateStartingChips={(chips) => void handleUpdateChips(chips)}
          onUpdateResultAdvanceSeconds={(seconds) =>
            void handleUpdateResultAdvanceSeconds(seconds)
          }
          onUpdateVisibility={(isPublic, title) =>
            void handleUpdateVisibility(isPublic, title)
          }
          onSendReaction={handleSendReaction}
          onLeaveRoom={() => void handleLeaveRoom()}
          onOpenRules={() => setRulesOpen(true)}
        />
      ) : (
        <GameTable
          room={room}
          myPlayerId={myPlayerId}
          busy={busy}
          onAction={(action) => void handleAction(action)}
          onSilentAction={handleSilentAction}
          onAutoNextRound={handleAutoNextRound}
          onSendReaction={handleSendReaction}
          onLeaveRoom={() => void handleLeaveRoom()}
          onOpenRules={() => setRulesOpen(true)}
        />
      )}

      <DeckGuideModal
        open={rulesOpen}
        onClose={() => setRulesOpen(false)}
        visibleCardCounts={visibleCardCounts}
      />
    </>
  );
}

export default function RoomPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center text-sm text-zinc-300">
          Connecting to room...
        </div>
      }
    >
      <RoomContent />
    </Suspense>
  );
}
