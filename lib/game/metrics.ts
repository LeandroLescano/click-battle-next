import {metricGauge, metricGaugeOnce, metricTiming} from "observability/sentry";

export const reportSnapshotSize = (sizeBytes: number) => {
  metricGauge("snapshot_size_bytes", sizeBytes);
};

export const reportParseTime = (durationMs: number) => {
  metricTiming("snapshot_parse_time_ms", durationMs, undefined, 0.1);
};

export const reportHostMetrics = (
  usersCount: number,
  isHost: boolean,
  gameMode: string
) => {
  if (!isHost) return;

  const roomTags = {game_mode: gameMode, is_host: "1"};

  metricGaugeOnce("snapshot_users_count", usersCount, roomTags, 0.1);
  metricGaugeOnce("room_users_count", usersCount, roomTags, 0.1);
};

export const reportApplyStateTime = (
  durationMs: number,
  isHost: boolean,
  gameMode: string
) => {
  const roomTags = {
    game_mode: gameMode,
    is_host: isHost ? "1" : "0"
  };

  metricTiming("local_state_apply_ms", durationMs, roomTags, 0.1);
};
