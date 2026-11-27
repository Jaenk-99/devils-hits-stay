const SESSION_PLAYER_ID_KEY = "hitstay_player_id";
const STORAGE_PLAYER_NAME_KEY = "hitstay_player_name";

function generatePlayerId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `p_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  }
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * 탭 단위로 고유한 playerId를 유지합니다.
 * - 새로고침 시 동일 플레이어로 자동 재접속
 * - 같은 브라우저에서 새 탭을 열면 별도 플레이어로 멀티플레이어 테스트 가능
 */
export function getOrCreatePlayerId(): string {
  if (typeof window === "undefined") return "";
  let id = window.sessionStorage.getItem(SESSION_PLAYER_ID_KEY);
  if (!id) {
    id = generatePlayerId();
    window.sessionStorage.setItem(SESSION_PLAYER_ID_KEY, id);
  }
  return id;
}

export function getSavedPlayerName(): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(STORAGE_PLAYER_NAME_KEY) ?? "";
}

export function savePlayerName(name: string): void {
  if (typeof window === "undefined") return;
  const trimmed = name.trim();
  if (trimmed) {
    window.localStorage.setItem(STORAGE_PLAYER_NAME_KEY, trimmed);
  }
}
