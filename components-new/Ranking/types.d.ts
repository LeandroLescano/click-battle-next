import type {GameMode} from "@leandrolescano/click-battle-core";

import type {availableRankings} from "lib/ranking/recovery";

export type RankingMode = Extract<GameMode, "classic-speed" | "reaction">;

export interface RankingProps {
  rankings: Awaited<ReturnType<typeof availableRankings>>;
}
