import {GameUser} from "@leandrolescano/click-battle-core";

import {Game} from "./Game";
import {RoomStats} from "./RoomStats";

export interface RoomGameMetrics {
  snapshotSizeBytes: number;
  parseTimeMs: number;
  usersCount: number;
  isHost: boolean;
  roomId: string;
}

export interface JoinAction {
  redirect: string | null;
  showPasswordPrompt: boolean;
  addUser: boolean;
  metricEvent?: {
    name: string;
    tags?: Record<string, string | number | boolean>;
  };
  breadcrumb?: {
    category: string;
    message: string;
    data?: Record<string, unknown>;
  };
}

export interface UseRoomGameReturn {
  currentGame: Game;
  serverNow: (() => number) | null;
  localUser: GameUser;
  isHost: boolean;
  roomStats: React.MutableRefObject<RoomStats>;
  leaving: boolean;
  rapidExitFailed: boolean;
  handleRapidExit: () => void;
  handleBackNavigation: () => void;
  handleInvite: () => void;

  error: Error | null;
}
