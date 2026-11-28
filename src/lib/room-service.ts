import {
  get,
  onDisconnect,
  onValue,
  ref,
  remove,
  runTransaction,
  set,
  type Database,
} from "firebase/database";
import { getFirebaseDatabase, isFirebaseConfigured } from "@/lib/firebase";
import {
  applyGameAction,
  createInitialRoom,
  createPlayerState,
  normalizeResultAdvanceSeconds,
  normalizeRoomState,
} from "@/lib/game-engine";
import { createPlayerReaction } from "@/lib/reactions";
import type {
  GameAction,
  PublicRoomSummary,
  ReactionKey,
  RoomState,
} from "@/types/game";

export type ConnectionMode = "firebase" | "local";

const ROOM_CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const LOCAL_ROOM_PREFIX = "hitstay_room_";
const LOCAL_CHANNEL_NAME = "hitstay_rooms_sync";
const PUBLIC_ROOM_STALE_MS = 2 * 60 * 60 * 1000;

export function getConnectionMode(): ConnectionMode {
  return isFirebaseConfigured() ? "firebase" : "local";
}

export function normalizeRoomCode(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function generateRoomCode(): string {
  let code = "";
  for (let i = 0; i < 6; i += 1) {
    const idx = Math.floor(Math.random() * ROOM_CODE_CHARS.length);
    code += ROOM_CODE_CHARS[idx];
  }
  return code;
}

function getLocalRoomKey(code: string): string {
  return `${LOCAL_ROOM_PREFIX}${normalizeRoomCode(code)}`;
}

function readLocalRoom(code: string): RoomState | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(getLocalRoomKey(code));
  if (!raw) return null;
  try {
    return normalizeRoomState(JSON.parse(raw) as RoomState);
  } catch {
    return null;
  }
}

function writeLocalRoom(room: RoomState | null, code: string): void {
  if (typeof window === "undefined") return;
  const key = getLocalRoomKey(code);
  if (room === null) {
    window.localStorage.removeItem(key);
  } else {
    window.localStorage.setItem(key, JSON.stringify(room));
  }

  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel(LOCAL_CHANNEL_NAME);
    channel.postMessage({ code: normalizeRoomCode(code), room });
    channel.close();
  }
}

function buildPublicRoomSummary(room: RoomState): PublicRoomSummary | null {
  if (!room.isPublic || room.phase !== "LOBBY") return null;
  const players = Object.values(room.players);
  if (players.length === 0) return null;
  const online: Record<string, boolean> = {};
  for (const p of players) {
    if (p.connected) {
      online[p.id] = true;
    }
  }
  const onlineCount = Object.keys(online).length;
  if (onlineCount === 0) return null;

  const hostName =
    room.players[room.hostId]?.name ?? players[0]?.name ?? "Host";

  return {
    code: room.code,
    title: room.title ?? "",
    hostName,
    playerCount: players.length,
    maxPlayers: room.config.maxPlayers,
    startingChips: room.config.startingChips,
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
    online,
  };
}

function sortPublicRooms(items: PublicRoomSummary[]): PublicRoomSummary[] {
  const now = Date.now();
  return items
    .map((item) => {
      if (!item || typeof item.code !== "string") return null;
      const onlineCount = item.online ? Object.keys(item.online).length : 0;
      if (onlineCount === 0) return null;
      if (now - (item.updatedAt ?? item.createdAt ?? 0) > PUBLIC_ROOM_STALE_MS) {
        return null;
      }
      return {
        ...item,
        playerCount: Math.min(item.playerCount || onlineCount, onlineCount),
      };
    })
    .filter((item): item is PublicRoomSummary => item !== null)
    .sort((a, b) => {
      const aFull = a.playerCount >= a.maxPlayers ? 1 : 0;
      const bFull = b.playerCount >= b.maxPlayers ? 1 : 0;
      if (aFull !== bFull) return aFull - bFull;
      return b.createdAt - a.createdAt;
    });
}

function readAllLocalPublicRooms(): PublicRoomSummary[] {
  if (typeof window === "undefined") return [];
  const results: PublicRoomSummary[] = [];
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const key = window.localStorage.key(i);
    if (!key || !key.startsWith(LOCAL_ROOM_PREFIX)) continue;
    const raw = window.localStorage.getItem(key);
    if (!raw) continue;
    try {
      const room = normalizeRoomState(JSON.parse(raw) as RoomState);
      const summary = buildPublicRoomSummary(room);
      if (summary) results.push(summary);
    } catch {
      // 손상된 로컬 항목 무시
    }
  }
  return sortPublicRooms(results);
}

async function syncPublicRoomIndex(
  db: Database,
  code: string,
  room: RoomState | null
): Promise<void> {
  const publicRef = ref(db, `publicRooms/${code}`);
  const summary = room ? buildPublicRoomSummary(room) : null;
  if (summary) {
    await set(publicRef, summary);
  } else {
    await remove(publicRef);
  }
}

async function runRoomTransaction(
  db: Database,
  code: string,
  mutator: (room: RoomState) => RoomState,
  notFoundMessage: string
): Promise<RoomState> {
  const roomRef = ref(db, `rooms/${code}`);

  const initialSnap = await get(roomRef);
  if (!initialSnap.exists()) {
    throw new Error(notFoundMessage);
  }

  let mutationError: Error | null = null;

  const result = await runTransaction(
    roomRef,
    (current) => {
      mutationError = null;

      // Firebase RTDB는 캐시가 비어 있을 때 첫 호출에 null을 전달할 수 있습니다.
      // 이때 abort(return undefined)하면 서버 값을 조회하지 못하고 즉시 실패하므로
      // current(null)를 그대로 반환해 서버 데이터로 재시도되도록 합니다.
      if (current === null) {
        return current;
      }

      try {
        return mutator(normalizeRoomState(current as RoomState));
      } catch (err) {
        mutationError =
          err instanceof Error ? err : new Error("요청 처리에 실패했습니다.");
        return;
      }
    },
    { applyLocally: false }
  );

  if (mutationError) {
    throw mutationError;
  }
  if (!result.committed || !result.snapshot.exists()) {
    throw new Error(notFoundMessage);
  }
  return normalizeRoomState(result.snapshot.val() as RoomState);
}

export async function createRoom(params: {
  hostId: string;
  hostName: string;
  startingChips?: number;
  resultAdvanceSeconds?: number;
  isPublic?: boolean;
  title?: string;
}): Promise<RoomState> {
  const hostName = params.hostName.trim();
  if (!hostName) {
    throw new Error("닉네임을 입력해 주세요.");
  }

  const db = getFirebaseDatabase();

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = generateRoomCode();

    if (db) {
      const roomRef = ref(db, `rooms/${code}`);
      const existing = await get(roomRef);
      if (existing.exists()) continue;

      const room = createInitialRoom({
        code,
        hostId: params.hostId,
        hostName,
        startingChips: params.startingChips,
        resultAdvanceSeconds: params.resultAdvanceSeconds,
        isPublic: params.isPublic ?? true,
        title: params.title,
      });
      await set(roomRef, room);
      await syncPublicRoomIndex(db, code, room).catch(() => {});
      return room;
    }

    if (readLocalRoom(code)) continue;
    const room = createInitialRoom({
      code,
      hostId: params.hostId,
      hostName,
      startingChips: params.startingChips,
      resultAdvanceSeconds: params.resultAdvanceSeconds,
      isPublic: params.isPublic ?? true,
      title: params.title,
    });
    writeLocalRoom(room, code);
    return room;
  }

  throw new Error("방 코드를 생성하지 못했습니다. 다시 시도해 주세요.");
}

export async function joinRoom(params: {
  code: string;
  playerId: string;
  playerName: string;
}): Promise<RoomState> {
  const code = normalizeRoomCode(params.code);
  const playerName = params.playerName.trim();

  if (!code) {
    throw new Error("방 코드를 입력해 주세요.");
  }
  if (!playerName) {
    throw new Error("닉네임을 입력해 주세요.");
  }

  const mutateJoin = (current: RoomState | null): RoomState => {
    if (!current) {
      throw new Error("존재하지 않는 방 코드입니다.");
    }
    const room = normalizeRoomState(structuredClone(current));
    const now = Date.now();

    const existing = room.players[params.playerId];
    if (existing) {
      existing.name = playerName;
      existing.connected = true;
      room.updatedAt = now;
      return room;
    }

    if (room.phase !== "LOBBY") {
      throw new Error("이미 게임이 진행 중인 방입니다.");
    }

    const count = Object.keys(room.players).length;
    if (count >= room.config.maxPlayers) {
      throw new Error(
        `방 정원(${room.config.maxPlayers}명)이 가득 찼습니다.`
      );
    }

    room.players[params.playerId] = createPlayerState(
      params.playerId,
      playerName,
      room.config.startingChips,
      now
    );
    room.logs = [
      ...room.logs,
      {
        id: `${now}_${Math.random().toString(36).slice(2, 8)}`,
        round: room.round,
        message: `${playerName}님이 방에 입장했습니다.`,
        timestamp: now,
      },
    ].slice(-60);
    room.updatedAt = now;
    return room;
  };

  const db = getFirebaseDatabase();
  if (db) {
    try {
      const nextRoom = await runRoomTransaction(
        db,
        code,
        (current) => mutateJoin(current),
        "존재하지 않는 방 코드입니다."
      );
      await syncPublicRoomIndex(db, code, nextRoom).catch(() => {});
      return nextRoom;
    } catch (err) {
      // 이미 사라졌거나 게임이 시작된 유령 공개방 항목 자동 정리
      if (
        err instanceof Error &&
        (err.message === "존재하지 않는 방 코드입니다." ||
          err.message === "이미 게임이 진행 중인 방입니다.")
      ) {
        await remove(ref(db, `publicRooms/${code}`)).catch(() => {});
      }
      throw err;
    }
  }

  const nextRoom = mutateJoin(readLocalRoom(code));
  writeLocalRoom(nextRoom, code);
  return nextRoom;
}

export async function leaveRoom(params: {
  code: string;
  playerId: string;
}): Promise<void> {
  const code = normalizeRoomCode(params.code);
  if (!code) return;

  const mutateLeave = (current: RoomState | null): RoomState | null => {
    if (!current) return null;
    const room = normalizeRoomState(structuredClone(current));
    const player = room.players[params.playerId];
    if (!player) return room;

    const now = Date.now();
    if (room.phase === "LOBBY") {
      delete room.players[params.playerId];
      const remaining = Object.values(room.players).sort(
        (a, b) => a.joinedAt - b.joinedAt
      );
      if (remaining.length === 0) {
        return null;
      }
      if (room.hostId === params.playerId) {
        room.hostId = remaining[0].id;
      }
      room.logs = [
        ...room.logs,
        {
          id: `${now}_${Math.random().toString(36).slice(2, 8)}`,
          round: 0,
          message: `${player.name}님이 대기실에서 나갔습니다.`,
          timestamp: now,
        },
      ].slice(-60);
      room.updatedAt = now;
      return room;
    }

    // 게임 진행 중이면 좌석을 유지하고 오프라인으로 표시
    player.connected = false;
    room.updatedAt = now;
    return room;
  };

  const db = getFirebaseDatabase();
  if (db) {
    const roomRef = ref(db, `rooms/${code}`);
    const snap = await get(roomRef);
    if (!snap.exists()) {
      await remove(ref(db, `publicRooms/${code}`)).catch(() => {});
      return;
    }
    const next = mutateLeave(snap.val() as RoomState);
    if (next === null) {
      await remove(roomRef);
      await syncPublicRoomIndex(db, code, null).catch(() => {});
    } else {
      await set(roomRef, next);
      await syncPublicRoomIndex(db, code, next).catch(() => {});
    }
    return;
  }

  const next = mutateLeave(readLocalRoom(code));
  writeLocalRoom(next, code);
}

export async function updateStartingChips(params: {
  code: string;
  actorId: string;
  startingChips: number;
}): Promise<void> {
  const code = normalizeRoomCode(params.code);
  const clamped = Math.max(5, Math.min(500, Math.floor(params.startingChips)));

  const mutate = (current: RoomState | null): RoomState => {
    if (!current) throw new Error("방을 찾을 수 없습니다.");
    const room = normalizeRoomState(structuredClone(current));
    if (room.phase !== "LOBBY") {
      throw new Error("대기실에서만 시작 칩을 변경할 수 있습니다.");
    }
    if (room.hostId !== params.actorId) {
      throw new Error("방장만 시작 칩을 변경할 수 있습니다.");
    }

    room.config.startingChips = clamped;
    for (const p of Object.values(room.players)) {
      p.chips = clamped;
    }
    room.updatedAt = Date.now();
    return room;
  };

  const db = getFirebaseDatabase();
  if (db) {
    const nextRoom = await runRoomTransaction(
      db,
      code,
      (current) => mutate(current),
      "방을 찾을 수 없습니다."
    );
    await syncPublicRoomIndex(db, code, nextRoom).catch(() => {});
    return;
  }

  const next = mutate(readLocalRoom(code));
  writeLocalRoom(next, code);
}

export async function updateResultAdvanceSeconds(params: {
  code: string;
  actorId: string;
  resultAdvanceSeconds: number;
}): Promise<void> {
  const code = normalizeRoomCode(params.code);
  const normalized = normalizeResultAdvanceSeconds(params.resultAdvanceSeconds);

  const mutate = (current: RoomState | null): RoomState => {
    if (!current) throw new Error("방을 찾을 수 없습니다.");
    const room = normalizeRoomState(structuredClone(current));
    if (room.phase !== "LOBBY") {
      throw new Error("대기실에서만 결과창 전환 설정을 변경할 수 있습니다.");
    }
    if (room.hostId !== params.actorId) {
      throw new Error("방장만 결과창 전환 설정을 변경할 수 있습니다.");
    }

    room.config.resultAdvanceSeconds = normalized;
    room.updatedAt = Date.now();
    return room;
  };

  const db = getFirebaseDatabase();
  if (db) {
    await runRoomTransaction(
      db,
      code,
      (current) => mutate(current),
      "방을 찾을 수 없습니다."
    );
    return;
  }

  const next = mutate(readLocalRoom(code));
  writeLocalRoom(next, code);
}

export async function updateRoomVisibility(params: {
  code: string;
  actorId: string;
  isPublic: boolean;
  title?: string;
}): Promise<void> {
  const code = normalizeRoomCode(params.code);

  const mutate = (current: RoomState | null): RoomState => {
    if (!current) throw new Error("방을 찾을 수 없습니다.");
    const room = normalizeRoomState(structuredClone(current));
    if (room.phase !== "LOBBY") {
      throw new Error("대기실에서만 방 공개 설정을 변경할 수 있습니다.");
    }
    if (room.hostId !== params.actorId) {
      throw new Error("방장만 방 공개 설정을 변경할 수 있습니다.");
    }

    room.isPublic = params.isPublic;
    if (typeof params.title === "string") {
      room.title = params.title.trim().slice(0, 30);
    }
    room.updatedAt = Date.now();
    return room;
  };

  const db = getFirebaseDatabase();
  if (db) {
    const nextRoom = await runRoomTransaction(
      db,
      code,
      (current) => mutate(current),
      "방을 찾을 수 없습니다."
    );
    await syncPublicRoomIndex(db, code, nextRoom).catch(() => {});
    return;
  }

  const next = mutate(readLocalRoom(code));
  writeLocalRoom(next, code);
}

export async function dispatchGameAction(params: {
  code: string;
  actorId: string;
  action: GameAction;
}): Promise<RoomState> {
  const code = normalizeRoomCode(params.code);
  const db = getFirebaseDatabase();

  if (db) {
    const next = await runRoomTransaction(
      db,
      code,
      (current) => applyGameAction(current, params.actorId, params.action),
      "방 정보를 찾을 수 없습니다."
    );
    if (
      params.action.type === "START_GAME" ||
      params.action.type === "RESET_TO_LOBBY"
    ) {
      await syncPublicRoomIndex(db, code, next).catch(() => {});
    }
    return next;
  }

  const current = readLocalRoom(code);
  if (!current) {
    throw new Error("방 정보를 찾을 수 없습니다.");
  }
  const next = applyGameAction(current, params.actorId, params.action);
  writeLocalRoom(next, code);
  return next;
}

export function subscribePublicRooms(
  onUpdate: (rooms: PublicRoomSummary[]) => void
): () => void {
  const db = getFirebaseDatabase();

  if (db) {
    const publicRoomsRef = ref(db, "publicRooms");
    return onValue(
      publicRoomsRef,
      (snapshot) => {
        if (!snapshot.exists()) {
          onUpdate([]);
          return;
        }
        const val = snapshot.val() as Record<string, PublicRoomSummary>;
        const entries = Object.values(val ?? {});
        const now = Date.now();
        // 접속자가 0명이고 마지막 활동 후 1분 이상 지난 빈 공개방 메타데이터는 DB에서 정리
        for (const entry of entries) {
          if (!entry || typeof entry.code !== "string") continue;
          const onlineCount = entry.online
            ? Object.keys(entry.online).length
            : 0;
          if (
            onlineCount === 0 &&
            now - (entry.updatedAt ?? entry.createdAt ?? 0) > 60_000
          ) {
            void remove(ref(db, `publicRooms/${entry.code}`)).catch(() => {});
          }
        }
        onUpdate(sortPublicRooms(entries));
      },
      () => {
        onUpdate([]);
      }
    );
  }

  let cancelled = false;
  queueMicrotask(() => {
    if (!cancelled) {
      onUpdate(readAllLocalPublicRooms());
    }
  });

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== "undefined") {
    channel = new BroadcastChannel(LOCAL_CHANNEL_NAME);
    channel.onmessage = () => {
      onUpdate(readAllLocalPublicRooms());
    };
  }

  const handleStorage = (event: StorageEvent) => {
    if (!event.key || event.key.startsWith(LOCAL_ROOM_PREFIX)) {
      onUpdate(readAllLocalPublicRooms());
    }
  };
  window.addEventListener("storage", handleStorage);

  return () => {
    cancelled = true;
    channel?.close();
    window.removeEventListener("storage", handleStorage);
  };
}

export function subscribeRoom(
  code: string,
  onUpdate: (room: RoomState | null) => void,
  onError?: (error: Error) => void
): () => void {
  const normalizedCode = normalizeRoomCode(code);
  const db = getFirebaseDatabase();

  if (db) {
    const roomRef = ref(db, `rooms/${normalizedCode}`);
    return onValue(
      roomRef,
      (snapshot) => {
        if (!snapshot.exists()) {
          onUpdate(null);
          return;
        }
        onUpdate(normalizeRoomState(snapshot.val() as RoomState));
      },
      (error) => {
        onError?.(error);
      }
    );
  }

  // 로컬 멀티탭 폴백: 초기 로드 + BroadcastChannel + storage 이벤트 동기화
  let cancelled = false;
  queueMicrotask(() => {
    if (!cancelled) {
      onUpdate(readLocalRoom(normalizedCode));
    }
  });

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== "undefined") {
    channel = new BroadcastChannel(LOCAL_CHANNEL_NAME);
    channel.onmessage = (
      event: MessageEvent<{ code: string; room: RoomState | null }>
    ) => {
      if (event.data?.code === normalizedCode) {
        onUpdate(event.data.room ? normalizeRoomState(event.data.room) : null);
      }
    };
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === getLocalRoomKey(normalizedCode)) {
      onUpdate(readLocalRoom(normalizedCode));
    }
  };
  window.addEventListener("storage", handleStorage);

  return () => {
    cancelled = true;
    channel?.close();
    window.removeEventListener("storage", handleStorage);
  };
}

export function attachPresence(code: string, playerId: string): () => void {
  const normalizedCode = normalizeRoomCode(code);
  const db = getFirebaseDatabase();
  if (!db || !playerId) {
    return () => {};
  }

  const infoConnectedRef = ref(db, ".info/connected");
  const playerConnectedRef = ref(
    db,
    `rooms/${normalizedCode}/players/${playerId}/connected`
  );
  let activeHandle: ReturnType<typeof onDisconnect> | null = null;

  const unsubscribe = onValue(infoConnectedRef, (snap) => {
    if (snap.val() !== true) return;
    const handle = onDisconnect(playerConnectedRef);
    activeHandle = handle;
    handle
      .set(false)
      .then(() => set(playerConnectedRef, true))
      .catch(() => {});
  });

  return () => {
    unsubscribe();
    activeHandle?.cancel().catch(() => {});
  };
}

/**
 * 공개방 대기실에 머무르는 동안 publicRooms/{code}/online/{playerId} 접속 상태를 유지하고,
 * 탭을 닫거나 연결이 끊어지면 Firebase 서버가 즉시 online 항목을 제거하도록 등록합니다.
 */
export function attachPublicLobbyPresence(
  code: string,
  playerId: string
): () => void {
  const normalizedCode = normalizeRoomCode(code);
  const db = getFirebaseDatabase();
  if (!db || !normalizedCode || !playerId) {
    return () => {};
  }

  let cancelled = false;
  const infoConnectedRef = ref(db, ".info/connected");
  const publicRoomRef = ref(db, `publicRooms/${normalizedCode}`);
  const onlineRef = ref(db, `publicRooms/${normalizedCode}/online/${playerId}`);
  let activeHandle: ReturnType<typeof onDisconnect> | null = null;

  const unsubscribe = onValue(infoConnectedRef, (connSnap) => {
    if (cancelled || connSnap.val() !== true) return;
    void get(publicRoomRef)
      .then((snap) => {
        if (cancelled || !snap.exists()) return;
        const handle = onDisconnect(onlineRef);
        activeHandle = handle;
        return handle.remove().then(() => {
          if (!cancelled) {
            return set(onlineRef, true);
          }
        });
      })
      .catch(() => {});
  });

  return () => {
    cancelled = true;
    unsubscribe();
    activeHandle?.cancel().catch(() => {});
  };
}

/**
 * 대기실(LOBBY)에서 연결이 끊긴(connected === false) 플레이어를 정리하고,
 * 방장이 끊긴 경우 남은 접속자 중 가장 먼저 입장한 플레이어에게 방장을 위임합니다.
 */
export async function pruneDisconnectedLobbyPlayers(
  code: string
): Promise<void> {
  const normalizedCode = normalizeRoomCode(code);
  const db = getFirebaseDatabase();
  if (!db || !normalizedCode) return;

  let changed = false;
  const nextRoom = await runRoomTransaction(
    db,
    normalizedCode,
    (current) => {
      if (current.phase !== "LOBBY") return current;

      const offlinePlayers = Object.values(current.players).filter(
        (p) => !p.connected
      );
      if (offlinePlayers.length === 0) return current;

      const onlinePlayers = Object.values(current.players)
        .filter((p) => p.connected)
        .sort((a, b) => a.joinedAt - b.joinedAt);
      // 접속 중인 플레이어가 최소 1명 이상일 때만 안전하게 퇴장 정리
      if (onlinePlayers.length === 0) return current;

      changed = true;
      const room = normalizeRoomState(structuredClone(current));
      const now = Date.now();

      for (const offline of offlinePlayers) {
        delete room.players[offline.id];
        room.logs = [
          ...room.logs,
          {
            id: `${now}_${Math.random().toString(36).slice(2, 8)}`,
            round: 0,
            message: `${offline.name}님이 연결이 끊어져 대기실에서 퇴장했습니다.`,
            timestamp: now,
          },
        ].slice(-60);
      }

      if (!room.players[room.hostId]) {
        room.hostId = onlinePlayers[0].id;
      }

      room.updatedAt = now;
      return room;
    },
    "방을 찾을 수 없습니다."
  ).catch(() => null);

  if (changed && nextRoom) {
    await syncPublicRoomIndex(db, normalizedCode, nextRoom).catch(() => {});
  }
}

export async function sendPlayerReaction(params: {
  code: string;
  playerId: string;
  key: ReactionKey;
}): Promise<void> {
  const normalizedCode = normalizeRoomCode(params.code);
  if (!normalizedCode || !params.playerId) return;

  const reaction = createPlayerReaction(params.key);
  const db = getFirebaseDatabase();

  if (db) {
    const reactionRef = ref(
      db,
      `rooms/${normalizedCode}/reactions/${params.playerId}`
    );
    await set(reactionRef, reaction);
    return;
  }

  const current = readLocalRoom(normalizedCode);
  if (!current) return;
  const next = normalizeRoomState(structuredClone(current));
  next.reactions = {
    ...next.reactions,
    [params.playerId]: reaction,
  };
  writeLocalRoom(next, normalizedCode);
}
