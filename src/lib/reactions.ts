import type { PlayerReaction, ReactionKey } from "@/types/game";

export interface ReactionOption {
  key: ReactionKey;
  emoji: string;
  label: string;
}

export const REACTION_OPTIONS: ReadonlyArray<ReactionOption> = [
  { key: "joy", emoji: "😄", label: "기쁨" },
  { key: "sad", emoji: "😢", label: "슬픔" },
  { key: "angry", emoji: "😡", label: "화남" },
  { key: "bleh", emoji: "😜", label: "메롱" },
  { key: "like", emoji: "👍", label: "좋아요" },
];

export function createPlayerReaction(key: ReactionKey): PlayerReaction {
  const option =
    REACTION_OPTIONS.find((item) => item.key === key) ?? REACTION_OPTIONS[0];
  const now = Date.now();
  return {
    id: `rx_${now}_${Math.random().toString(36).slice(2, 7)}`,
    key: option.key,
    emoji: option.emoji,
    label: option.label,
    timestamp: now,
  };
}
