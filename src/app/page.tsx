"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { ContactModal } from "@/components/ContactModal";
import { LanguageToggle } from "@/components/LanguageToggle";
import {
  UpdateNoticeModal,
  dismissLatestUpdateNotice,
  useIsUpdateNoticeDismissed,
} from "@/components/UpdateNoticeModal";
import { DeckGuideModal } from "@/components/game/DeckGuideModal";
import { GameRulesContent } from "@/components/game/GameRulesContent";
import { trackAnalyticsEvent } from "@/lib/firebase";
import {
  RESULT_ADVANCE_MAX_SECONDS,
  RESULT_ADVANCE_MIN_SECONDS,
} from "@/lib/game-engine";
import { localizeError, useLocale } from "@/lib/i18n";
import {
  getOrCreatePlayerId,
  getSavedPlayerName,
  savePlayerName,
} from "@/lib/player-session";
import {
  createRoom,
  getConnectionMode,
  joinRoom,
  normalizeRoomCode,
  subscribePublicRooms,
} from "@/lib/room-service";
import type { PublicRoomSummary } from "@/types/game";

const emptySubscribe = () => () => {};
const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() ?? "";

export default function HomePage() {
  const router = useRouter();
  const { locale, isEn } = useLocale();
  const nicknameInputRef = useRef<HTMLInputElement | null>(null);
  const savedName = useSyncExternalStore(
    emptySubscribe,
    getSavedPlayerName,
    () => ""
  );
  const [draftNickname, setDraftNickname] = useState<string | null>(null);
  const nickname = draftNickname ?? savedName;
  const connectionMode = getConnectionMode();
  const [startingChips, setStartingChips] = useState(30);
  const [resultAdvanceMode, setResultAdvanceMode] = useState<"auto" | "manual">(
    "auto"
  );
  const [resultAdvanceSec, setResultAdvanceSec] = useState(5);
  const [isPublicRoom, setIsPublicRoom] = useState(true);
  const [roomTitle, setRoomTitle] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [joiningCode, setJoiningCode] = useState<string | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const isUpdateDismissed = useIsUpdateNoticeDismissed();
  const [updateNoticeOverride, setUpdateNoticeOverride] = useState<
    boolean | null
  >(null);
  const updateNoticeOpen = updateNoticeOverride ?? !isUpdateDismissed;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = subscribePublicRooms((rooms) => {
      setPublicRooms(rooms);
    });
    return () => {
      unsubscribe();
    };
  }, []);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = nickname.trim();
    if (!trimmed) {
      setError("닉네임을 먼저 입력해 주세요.");
      nicknameInputRef.current?.focus();
      return;
    }

    try {
      setBusy(true);
      savePlayerName(trimmed);
      const playerId = getOrCreatePlayerId();
      const room = await createRoom({
        hostId: playerId,
        hostName: trimmed,
        startingChips,
        resultAdvanceSeconds:
          resultAdvanceMode === "manual" ? 0 : resultAdvanceSec,
        isPublic: isPublicRoom,
        title: isPublicRoom ? roomTitle : "",
      });
      trackAnalyticsEvent("room_create", {
        starting_chips: startingChips,
        is_public: isPublicRoom,
      });
      router.push(`/room?code=${room.code}`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? "Failed to create room."
            : "방 생성에 실패했습니다."
      );
      setBusy(false);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = nickname.trim();
    const code = normalizeRoomCode(joinCode);

    if (!trimmed) {
      setError("닉네임을 먼저 입력해 주세요.");
      nicknameInputRef.current?.focus();
      return;
    }
    if (!code) {
      setError("입장할 방 코드를 입력해 주세요.");
      return;
    }

    try {
      setBusy(true);
      savePlayerName(trimmed);
      const playerId = getOrCreatePlayerId();
      await joinRoom({
        code,
        playerId,
        playerName: trimmed,
      });
      trackAnalyticsEvent("room_join", { entry_method: "code" });
      router.push(`/room?code=${code}`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? "Failed to join room."
            : "방 입장에 실패했습니다."
      );
      setBusy(false);
    }
  };

  const handleJoinPublicRoom = async (code: string) => {
    setError(null);
    const trimmed = nickname.trim();
    if (!trimmed) {
      setError("닉네임을 먼저 입력해 주세요.");
      nicknameInputRef.current?.focus();
      nicknameInputRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
      return;
    }

    try {
      setBusy(true);
      setJoiningCode(code);
      savePlayerName(trimmed);
      const playerId = getOrCreatePlayerId();
      await joinRoom({
        code,
        playerId,
        playerName: trimmed,
      });
      trackAnalyticsEvent("room_join", { entry_method: "public_list" });
      router.push(`/room?code=${code}`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? "Failed to join room."
            : "방 입장에 실패했습니다."
      );
      setBusy(false);
      setJoiningCode(null);
    }
  };

  return (
    <div className="flex flex-1 flex-col justify-between px-4 py-8 sm:px-8">
      <header className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-red-500/40 bg-red-950/60 text-lg text-red-400 shadow-[0_0_18px_rgba(220,38,38,0.25)]">
            ♠
          </span>
          <div>
            <span className="text-lg font-black tracking-tight text-white">
              DEVIL&apos;S <span className="text-red-500">HITS STAY</span>
            </span>
            <p className="text-[11px] text-zinc-400">
              {isEn
                ? "Real-time Multiplayer Psychological Card Game"
                : "실시간 멀티플레이어 심리전 카드 게임"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {connectionMode === "local" && (
            <span className="rounded-full border border-white/15 bg-zinc-900/80 px-3 py-1 text-xs font-semibold text-zinc-300">
              {isEn ? "Local Multi-Tab Test Mode" : "로컬 멀티탭 테스트 모드"}
            </span>
          )}
          <button
            type="button"
            onClick={() => setUpdateNoticeOverride(true)}
            className="rounded-xl border border-white/15 bg-black/55 px-3 py-1.5 text-xs font-bold text-zinc-200 hover:border-red-500/45 hover:bg-white/10"
          >
            {isEn ? "Updates" : "업데이트"}
          </button>
          <button
            type="button"
            onClick={() => setRulesOpen(true)}
            className="rounded-xl border border-red-500/35 bg-red-600/15 px-3.5 py-1.5 text-xs font-bold text-red-200 hover:bg-red-600/25"
          >
            {isEn ? "? Help (Rules)" : "? 도움말 (게임 룰)"}
          </button>
          <LanguageToggle />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center py-10">
        <div className="text-center">
          <div className="mb-6 flex items-center justify-center gap-3">
            <div className="-rotate-6 rounded-2xl border border-red-500/50 bg-gradient-to-br from-red-600/35 via-red-950/75 to-black px-5 py-4 shadow-[0_12px_32px_rgba(220,38,38,0.28)]">
              <p className="text-2xl font-black text-red-400">HITS</p>
              <p className="text-[11px] text-red-100/80">
                {isEn ? "+1 Face-Up Card" : "+1 카드 공개"}
              </p>
            </div>
            <div className="rotate-6 rounded-2xl border border-white/20 bg-gradient-to-br from-zinc-800/80 via-zinc-950 to-black px-5 py-4 shadow-2xl">
              <p className="text-2xl font-black text-white">STAY</p>
              <p className="text-[11px] text-zinc-300">
                {isEn ? "Mind Games & Betting" : "심리전 & 베팅"}
              </p>
            </div>
          </div>

          <h1 className="text-4xl font-black tracking-tight text-white sm:text-5xl">
            Devil&apos;s <span className="text-red-500">Hits Stay</span>
          </h1>
          <p className="mt-2 text-xs font-semibold tracking-wide text-red-300/90 sm:text-sm">
            {isEn
              ? "Real-time Online Card Game Inspired by The Devil's Plan 3 (Hit, Stay)"
              : "데블스플랜3 히트 스테이 (Hit, Stay) 실시간 온라인 카드 게임"}
          </p>
          <p className="mx-auto mt-2.5 max-w-xl text-sm leading-6 text-zinc-300 sm:text-base">
            {isEn ? (
              <>
                Keep your hand sum within the Limit Number (5–12), outsmart rivals
                across two betting rounds with{" "}
                <strong className="text-red-400">-1 cards</strong>, and be the
                last player standing.
              </>
            ) : (
              <>
                한계 숫자(5~12)를 넘지 않도록 카드 합을 조절하고, 2번의 베팅과{" "}
                <strong className="text-red-400">-1 카드</strong> 심리전으로
                최후의 1인이 되어 보세요.
              </>
            )}
          </p>
        </div>

        {/* 공통 닉네임 입력 + 방 생성 / 코드 입장 */}
        <div className="mx-auto mt-8 w-full max-w-3xl rounded-3xl border border-red-500/20 bg-zinc-950/75 p-5 shadow-2xl sm:p-6">
          <label
            htmlFor="nickname-input"
            className="block text-xs font-bold uppercase tracking-wider text-red-400"
          >
            {isEn ? "PLAYER NICKNAME" : "플레이어 닉네임"}
          </label>
          <input
            ref={nicknameInputRef}
            id="nickname-input"
            type="text"
            maxLength={16}
            placeholder={
              isEn
                ? "Enter your display name"
                : "게임에서 사용할 닉네임을 입력하세요"
            }
            value={nickname}
            onChange={(e) => setDraftNickname(e.target.value)}
            className="mt-2 w-full rounded-2xl border border-white/15 bg-black/60 px-4 py-3 text-base font-medium text-white placeholder:text-zinc-500 outline-none focus:border-red-500"
          />

          {error && (
            <div className="mt-4 rounded-xl border border-red-500/50 bg-red-600/20 px-4 py-2.5 text-sm font-medium text-red-200">
              {localizeError(error, locale)}
            </div>
          )}

          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* 새 방 만들기 */}
            <form
              onSubmit={handleCreateRoom}
              className="flex flex-col justify-between rounded-2xl border border-red-500/30 bg-gradient-to-b from-red-950/35 to-black/60 p-5"
            >
              <div>
                <h2 className="text-lg font-extrabold text-white">
                  {isEn ? "Create New Room" : "새 방 만들기"}
                </h2>
                <p className="mt-1 text-xs text-zinc-300">
                  {isEn
                    ? "Host a table for 2–5 players."
                    : "방장이 되어 새 테이블을 엽니다. (2~5명)"}
                </p>

                {/* 공개방 / 비공개방 선택 */}
                <div className="mt-4">
                  <p className="text-xs font-semibold text-zinc-300">
                    {isEn ? "Room Visibility" : "방 공개 설정"}
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsPublicRoom(true)}
                      className={`rounded-xl py-2 text-xs font-extrabold transition ${
                        isPublicRoom
                          ? "bg-red-600 text-white shadow"
                          : "border border-white/15 bg-black/45 text-zinc-300 hover:bg-white/10"
                      }`}
                    >
                      {isEn ? "Public Room" : "공개방"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsPublicRoom(false)}
                      className={`rounded-xl py-2 text-xs font-extrabold transition ${
                        !isPublicRoom
                          ? "bg-zinc-100 text-zinc-950 shadow"
                          : "border border-white/15 bg-black/45 text-zinc-300 hover:bg-white/10"
                      }`}
                    >
                      {isEn ? "Private Room" : "비공개방"}
                    </button>
                  </div>
                  <p className="mt-1.5 text-[11px] text-zinc-400">
                    {isPublicRoom
                      ? isEn
                        ? "Shown in the Public Rooms list so anyone can join."
                        : "아래 공개방 리스트에 표시되어 누구나 입장할 수 있습니다."
                      : isEn
                        ? "Invite-only via room code or invite link."
                        : "방 코드나 초대 링크를 공유받은 사람만 입장할 수 있습니다."}
                  </p>
                </div>

                {/* 공개방 제목 (선택 입력) */}
                {isPublicRoom && (
                  <div className="mt-3.5">
                    <label
                      htmlFor="room-title-input"
                      className="block text-xs font-semibold text-zinc-300"
                    >
                      {isEn ? "Room Title (Optional)" : "방 제목 (선택)"}
                    </label>
                    <input
                      id="room-title-input"
                      type="text"
                      maxLength={30}
                      placeholder={
                        isEn
                          ? nickname.trim()
                            ? `Default: ${nickname.trim()}'s Room`
                            : "Leave blank for default title"
                          : nickname.trim()
                            ? `비워두면 '${nickname.trim()}님의 방'`
                            : "비워두면 '닉네임님의 방'"
                      }
                      value={roomTitle}
                      onChange={(e) => setRoomTitle(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/60 px-3 py-2 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-red-500"
                    />
                  </div>
                )}

                <div className="mt-4">
                  <label
                    htmlFor="chips-input"
                    className="block text-xs font-semibold text-zinc-300"
                  >
                    {isEn
                      ? "Starting Chips (Default: 30)"
                      : "시작 칩 개수 (기본 30개)"}
                  </label>
                  <div className="mt-2 flex items-center gap-2">
                    {[20, 30, 50].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setStartingChips(preset)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                          startingChips === preset
                            ? "bg-red-600 text-white"
                            : "border border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10"
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                    <input
                      id="chips-input"
                      type="number"
                      min={5}
                      max={500}
                      value={startingChips}
                      onChange={(e) => setStartingChips(Number(e.target.value))}
                      className="w-20 rounded-lg border border-white/15 bg-black/60 px-2.5 py-1 text-center font-mono text-xs font-bold text-white outline-none focus:border-red-500"
                    />
                  </div>
                </div>

                {/* 결과창 전환 시간 설정 */}
                <div className="mt-4">
                  <p className="text-xs font-semibold text-zinc-300">
                    {isEn ? "Result Screen Advance" : "결과창 전환 방식"}
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setResultAdvanceMode("auto")}
                      className={`rounded-xl py-1.5 text-xs font-bold transition ${
                        resultAdvanceMode === "auto"
                          ? "bg-red-600 text-white shadow"
                          : "border border-white/15 bg-black/45 text-zinc-300 hover:bg-white/10"
                      }`}
                    >
                      {isEn ? "Auto (3–15s)" : "자동 (3~15초)"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setResultAdvanceMode("manual")}
                      className={`rounded-xl py-1.5 text-xs font-bold transition ${
                        resultAdvanceMode === "manual"
                          ? "bg-zinc-100 text-zinc-950 shadow"
                          : "border border-white/15 bg-black/45 text-zinc-300 hover:bg-white/10"
                      }`}
                    >
                      {isEn ? "Host Manual" : "방장 수동"}
                    </button>
                  </div>
                  {resultAdvanceMode === "auto" ? (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {[3, 5, 10, 15].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setResultAdvanceSec(preset)}
                          className={`rounded-lg px-2 py-1 text-xs font-bold transition ${
                            resultAdvanceSec === preset
                              ? "bg-red-600 text-white"
                              : "border border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10"
                          }`}
                        >
                          {isEn ? `${preset}s` : `${preset}초`}
                        </button>
                      ))}
                      <input
                        aria-label={
                          isEn ? "Result advance seconds" : "결과창 대기 시간(초)"
                        }
                        type="number"
                        min={RESULT_ADVANCE_MIN_SECONDS}
                        max={RESULT_ADVANCE_MAX_SECONDS}
                        value={resultAdvanceSec}
                        onChange={(e) =>
                          setResultAdvanceSec(Number(e.target.value))
                        }
                        className="w-16 rounded-lg border border-white/15 bg-black/60 px-2 py-1 text-center font-mono text-xs font-bold text-white outline-none focus:border-red-500"
                      />
                    </div>
                  ) : (
                    <p className="mt-1.5 text-[11px] text-zinc-400">
                      {isEn
                        ? "Host clicks 'Start Next Round' after reviewing results."
                        : "결과를 충분히 확인한 뒤 방장이 직접 다음 라운드를 시작합니다."}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="mt-5 w-full rounded-xl bg-red-600 py-3 text-sm font-extrabold text-white shadow-[0_6px_20px_rgba(220,38,38,0.35)] transition hover:bg-red-500 disabled:opacity-50"
              >
                {busy && !joiningCode
                  ? isEn
                    ? "Creating..."
                    : "처리 중..."
                  : isPublicRoom
                    ? isEn
                      ? "Create Public Room"
                      : "공개방 만들고 입장하기"
                    : isEn
                      ? "Create Private Room"
                      : "비공개방 만들고 입장하기"}
              </button>
            </form>

            {/* 방 코드로 입장 */}
            <form
              onSubmit={handleJoinRoom}
              className="flex flex-col justify-between rounded-2xl border border-white/15 bg-black/55 p-5"
            >
              <div>
                <h2 className="text-lg font-extrabold text-white">
                  {isEn ? "Join with Room Code" : "방 코드로 입장"}
                </h2>
                <p className="mt-1 text-xs text-zinc-300">
                  {isEn
                    ? "Enter the 6-character code for a private or friend's room."
                    : "비공개방이나 친구에게 공유받은 6자리 코드를 입력하세요."}
                </p>

                <div className="mt-4">
                  <label
                    htmlFor="room-code-input"
                    className="block text-xs font-semibold text-zinc-300"
                  >
                    {isEn ? "Room Code" : "방 코드"}
                  </label>
                  <input
                    id="room-code-input"
                    type="text"
                    maxLength={8}
                    placeholder={isEn ? "e.g. AB12CD" : "예: AB12CD"}
                    value={joinCode}
                    onChange={(e) =>
                      setJoinCode(normalizeRoomCode(e.target.value))
                    }
                    className="mt-2 w-full rounded-xl border border-white/15 bg-black/60 px-3.5 py-2.5 font-mono text-base font-bold tracking-[0.2em] text-white uppercase placeholder:font-normal placeholder:tracking-normal placeholder:text-zinc-500 outline-none focus:border-red-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="mt-5 w-full rounded-xl bg-zinc-100 py-3 text-sm font-extrabold text-zinc-950 shadow transition hover:bg-white disabled:opacity-50"
              >
                {busy && !joiningCode
                  ? isEn
                    ? "Joining..."
                    : "입장 중..."
                  : isEn
                    ? "Join with Code"
                    : "코드로 입장하기"}
              </button>
            </form>
          </div>

          {connectionMode === "local" && (
            <p className="mt-5 rounded-xl border border-white/10 bg-black/45 px-4 py-3 text-xs leading-5 text-zinc-400">
              {isEn ? (
                <>
                  <strong className="text-red-400">Local Test Tip:</strong>{" "}
                  Firebase env vars (
                  <code className="text-zinc-200">.env.local</code>) are not
                  configured yet, so local multi-tab mode is active. Open{" "}
                  <strong className="text-zinc-200">2 or more tabs</strong> and
                  join the same room code or public room to test multiplayer
                  right away.
                </>
              ) : (
                <>
                  <strong className="text-red-400">로컬 테스트 팁:</strong> 아직
                  Firebase 환경변수(
                  <code className="text-zinc-200">.env.local</code>)가 설정되지
                  않아 로컬 멀티탭 모드로 동작 중입니다. 이 브라우저에서{" "}
                  <strong className="text-zinc-200">새 탭을 2개 이상</strong>{" "}
                  열어 공개방이나 방 코드로 입장하면 즉시 멀티플레이어를 테스트할
                  수 있습니다.
                </>
              )}
            </p>
          )}
        </div>

        {/* 실시간 공개방 리스트 섹션 */}
        <section className="mx-auto mt-6 w-full max-w-3xl rounded-3xl border border-red-500/20 bg-zinc-950/75 p-5 shadow-2xl sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3.5">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" />
              <h2 className="text-base font-extrabold text-white sm:text-lg">
                {isEn
                  ? `Open Public Rooms (${publicRooms.length})`
                  : `열려 있는 공개방 (${publicRooms.length})`}
              </h2>
            </div>
            <p className="text-[11px] text-zinc-400">
              {isEn
                ? "Enter your nickname above and click Join."
                : "위에서 닉네임을 입력한 뒤 원하는 방에 바로 입장하세요."}
            </p>
          </div>

          {publicRooms.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-white/10 bg-black/40 px-4 py-7 text-center">
              <p className="text-sm font-semibold text-zinc-300">
                {isEn
                  ? "No public rooms waiting right now."
                  : "현재 대기 중인 공개방이 없습니다."}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                {isEn
                  ? "Create a new Public Room above and wait for challengers!"
                  : "위에서 새 공개방을 만들어 다른 플레이어를 기다려 보세요!"}
              </p>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {publicRooms.map((item) => {
                const isFull = item.playerCount >= item.maxPlayers;
                const displayTitle =
                  item.title.trim() ||
                  (isEn
                    ? `${item.hostName}'s Room`
                    : `${item.hostName}님의 방`);
                const isJoiningThis = joiningCode === item.code;

                return (
                  <div
                    key={item.code}
                    className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 transition ${
                      isFull
                        ? "border-white/10 bg-black/45 opacity-70"
                        : "border-red-500/25 bg-gradient-to-br from-red-950/25 via-black/65 to-black hover:border-red-500/50"
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="truncate text-sm font-extrabold text-white">
                          {displayTitle}
                        </h3>
                        <span className="shrink-0 rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-zinc-300">
                          {item.code}
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400">
                        <span>
                          {isEn ? "Host: " : "방장: "}
                          <strong className="text-zinc-200">
                            {item.hostName}
                          </strong>
                        </span>
                        <span>
                          {isEn ? "Chips: " : "시작 칩: "}
                          <strong className="font-mono text-amber-300">
                            {item.startingChips}
                          </strong>
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-bold ${
                          isFull
                            ? "bg-zinc-800 text-zinc-400"
                            : "bg-red-600/20 text-red-200"
                        }`}
                      >
                        {item.playerCount} / {item.maxPlayers}
                        {isEn ? " players" : "명"}
                      </span>

                      <button
                        type="button"
                        disabled={isFull || busy}
                        onClick={() => void handleJoinPublicRoom(item.code)}
                        className="rounded-xl bg-red-600 px-3.5 py-1.5 text-xs font-extrabold text-white shadow transition hover:bg-red-500 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-400"
                      >
                        {isFull
                          ? isEn
                            ? "Full"
                            : "정원 마감"
                          : isJoiningThis
                            ? isEn
                              ? "Joining..."
                              : "입장 중..."
                            : isEn
                              ? "Join"
                              : "입장하기"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 메인 화면 인라인 게임 도움말 섹션 */}
        <section
          id="game-rules"
          className="mx-auto mt-10 w-full max-w-5xl rounded-3xl border border-red-500/20 bg-zinc-950/70 p-6 shadow-2xl sm:p-8"
        >
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b border-white/10 pb-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-red-400">
                HOW TO PLAY
              </p>
              <h2 className="mt-1 text-2xl font-extrabold text-white">
                {isEn
                  ? "Devil's Hits Stay — Game Rules"
                  : "Devil's Hits Stay (히트 스테이) 게임 도움말"}
              </h2>
            </div>
            <p className="text-xs text-zinc-400">
              {isEn
                ? "New here? Review the rules below and jump right into a room."
                : "처음 플레이하시나요? 아래 규칙을 확인하고 바로 방에 참여해 보세요."}
            </p>
          </div>

          <GameRulesContent />
        </section>
      </main>

      <footer className="mx-auto mt-12 w-full max-w-5xl space-y-2 border-t border-white/10 pt-16 pb-2 text-center text-xs leading-5 text-zinc-500">
        <div className="flex flex-wrap items-center justify-center gap-3 pb-2">
          <p className="font-medium text-zinc-400">
            {isEn
              ? "Devil's Hits Stay Multiplayer Card Game · 2–5 Player Real-time Mind Games"
              : "Devil's Hits Stay Multiplayer Card Game · 2~5인 실시간 심리전"}
          </p>
          {CONTACT_EMAIL && (
            <button
              type="button"
              onClick={() => setContactOpen(true)}
              className="rounded-full border border-red-500/35 bg-red-600/15 px-3.5 py-1 text-xs font-bold text-red-200 transition hover:bg-red-600/25"
            >
              {isEn ? "Contact Us" : "문의하기"}
            </button>
          )}
        </div>
        {isEn ? (
          <>
            <p>
              This site is an{" "}
              <strong className="font-semibold text-zinc-300">
                unofficial fan-made Hit, Stay game
              </strong>{" "}
              inspired by <em>The Devil&apos;s Plan 3</em>.
            </p>
            <p>
              Created solely for non-commercial fan enjoyment. We claim no
              copyright or ownership over the original show, titles, or game
              rules; all rights belong to their respective owners.
            </p>
            <p className="pt-2 text-sm font-bold text-red-400">
              Congratulations on your victory.
            </p>
          </>
        ) : (
          <>
            <p>
              본 사이트는 데블스플랜3(《데블스 플랜 3》)에서 영감을 받아 제작된{" "}
              <strong className="font-semibold text-zinc-300">
                비공식 팬메이드(Fan-made) Hit, Stay 게임
              </strong>
              입니다.
            </p>
            <p>
              비영리·팬심 목적으로 제작되었으며, 원작 프로그램 및 관련 명칭·게임
              규칙에 대한 어떠한 저작권이나 권리도 주장하지 않습니다. 모든 권리는
              원저작권자에게 귀속됩니다.
            </p>
            <p className="pt-2 text-sm font-bold text-red-400">
              우승을 축하드립니다.
            </p>
          </>
        )}
      </footer>

      <DeckGuideModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      <UpdateNoticeModal
        open={updateNoticeOpen}
        onClose={() => setUpdateNoticeOverride(false)}
        onDismissForever={() => {
          dismissLatestUpdateNotice();
          setUpdateNoticeOverride(false);
        }}
      />
      {CONTACT_EMAIL && (
        <ContactModal
          open={contactOpen}
          email={CONTACT_EMAIL}
          onClose={() => setContactOpen(false)}
        />
      )}
    </div>
  );
}
