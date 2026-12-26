import type {GameMode} from "@leandrolescano/click-battle-core";

import {
  canRankReaction,
  type ReactionRoundSummary
} from "../game/compatReactionSummary.ts";

export interface PublicClassicRankingEntry {
  key: string;
  username: string;
  cps: number;
  time: number;
  mode: "classic-speed";
}

export interface PublicReactionRankingEntry {
  key: string;
  mode: "reaction";
  reactionMs: number;
  roundsWon: number;
  username: string;
}

export type PublicRankingEntry =
  PublicClassicRankingEntry | PublicReactionRankingEntry;

export interface ReactionRankingRoom {
  gamesPlayed?: Array<
    ReactionRoundSummary & {
      gameMode?: GameMode;
      eligible?: boolean;
      reactionWindowMs?: number;
      winnerMetric?: "clicks" | "reactionMs";
      winnerScore?: number | null;
      winnerUsername?: string;
    }
  >;
}

type ClassicRankingRowData = Pick<
  PublicClassicRankingEntry,
  "username" | "cps" | "time"
>;

export const toPublicClassicRankingEntry = (
  entry: ClassicRankingRowData,
  index: number | "local"
): PublicClassicRankingEntry => ({
  // Keep the internal profile and authentication identifiers out of the RSC response.
  key: `classic-${index}`,
  username: entry.username,
  cps: entry.cps,
  time: entry.time,
  mode: "classic-speed"
});

export const buildPublicReactionRanking = (
  rooms: readonly ReactionRankingRoom[]
): PublicReactionRankingEntry[] => {
  const reactionMap = new Map<string, PublicReactionRankingEntry>();

  rooms.forEach((room) => {
    if (!Array.isArray(room?.gamesPlayed)) return;
    const seen = new Set<string>();
    room.gamesPlayed.forEach((game) => {
      if (
        !game ||
        game.gameMode !== "reaction" ||
        game.eligible !== true ||
        game.winnerMetric !== "reactionMs" ||
        typeof game.winnerScore !== "number" ||
        !Number.isFinite(game.winnerScore) ||
        typeof game.winnerUsername !== "string" ||
        !game.winnerUsername.trim()
      ) {
        return;
      }

      const reactionMs = Math.round(game.winnerScore);
      const reactionWindowMs = game.reactionWindowMs;

      if (
        game.winnerScore < 100 ||
        (reactionWindowMs !== undefined &&
          (!Number.isFinite(reactionWindowMs) ||
            game.winnerScore > reactionWindowMs))
      ) {
        return;
      }
      // Current clients send a full summary. Earlier explicit approvals lack a
      // round id. Never infer eligibility for records that were not marked.
      if (game.roundId !== undefined) {
        if (!canRankReaction(game) || seen.has(game.roundId)) return;
        seen.add(game.roundId);
      }
      const entry = reactionMap.get(game.winnerUsername);

      if (!entry) {
        reactionMap.set(game.winnerUsername, {
          key: `${game.winnerUsername}-reaction`,
          mode: "reaction",
          reactionMs,
          roundsWon: 1,
          username: game.winnerUsername
        });
        return;
      }

      entry.roundsWon += 1;
      entry.reactionMs = Math.min(entry.reactionMs, reactionMs);
    });
  });

  return [...reactionMap.values()].sort((left, right) => {
    if (left.reactionMs !== right.reactionMs) {
      return left.reactionMs - right.reactionMs;
    }

    if (left.roundsWon !== right.roundsWon) {
      return right.roundsWon - left.roundsWon;
    }

    return left.username.localeCompare(right.username);
  });
};
