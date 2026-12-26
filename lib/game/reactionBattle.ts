import {GameModeSettings, GameUser} from "@leandrolescano/click-battle-core";

import type {ReactionResult, ReactionRound, ReactionSession} from "interfaces";

import {readActiveReactionRound} from "./compatActiveReactionRound";
import {compareReactionTimes} from "./compatReactionSummary";

export const DEFAULT_REACTION_WINDOW_MS = 1500;
export const DEFAULT_REACTION_SYNC_BUFFER_MS = 1200;
export const MIN_REACTION_DELAY_MS = 1200;
export const MAX_REACTION_DELAY_MS = 2600;
export const MIN_PLAUSIBLE_REACTION_MS = 100;

export const getReactionWindowMs = (modeSettings?: GameModeSettings | null) => {
  if (modeSettings?.gameMode === "reaction") {
    return modeSettings.config.windowMs;
  }

  return DEFAULT_REACTION_WINDOW_MS;
};

const createReactionSession = ({
  signalAt,
  signalDelayMs,
  syncBufferMs
}: {
  signalAt: number;
  signalDelayMs: number;
  syncBufferMs: number;
}): ReactionSession => ({
  status: "scheduled",
  signalAt,
  signalDelayMs,
  syncBufferMs,
  results: {},
  winnerKey: null
});

export const createReactionRound = ({
  roundId,
  signalAt,
  signalDelayMs,
  syncBufferMs,
  windowMs
}: {
  roundId: string;
  signalAt: number;
  signalDelayMs: number;
  syncBufferMs: number;
  windowMs: number;
}): ReactionRound => ({
  ...createReactionSession({signalAt, signalDelayMs, syncBufferMs}),
  roundId,
  windowMs
});

export const getReactionRound = (room: unknown) =>
  readActiveReactionRound(
    room,
    DEFAULT_REACTION_WINDOW_MS
  ) as ReactionRound | null;

export const nextReactionRoundId = () =>
  `reaction-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

export const buildReactionResultList = (
  users: GameUser[],
  results: Record<string, ReactionResult> = {}
) =>
  users.map((user) => {
    const playerKey = user.key || user.username;

    return (
      results[playerKey] || {
        playerKey,
        username: user.username,
        status: "waiting" as const
      }
    );
  });

export const getReactionWinner = (
  users: GameUser[],
  results: Record<string, ReactionResult> = {}
) => {
  const validResults = buildReactionResultList(users, results).filter(
    (result) =>
      result.status === "valid" && typeof result.reactionMs === "number"
  );

  return validResults.sort(compareReactionTimes)[0] ?? null;
};

export const haveAllPlayersReacted = (
  users: GameUser[],
  results: Record<string, ReactionResult> = {}
) =>
  users.every((user) => {
    const playerKey = user.key || user.username;
    const result = results[playerKey];

    return Boolean(result && result.status !== "waiting");
  });
