import type {ParsedGameSnapshot} from "@leandrolescano/click-battle-core";

import {
  diagnosticsEnabled,
  breadcrumb,
  breadcrumbOnce,
  withSpanMin
} from "observability/sentry";

import {reportParseTime, reportSnapshotSize} from "./metrics";
import {readRealtimeRoom} from "./readRealtimeRoom";

interface ProcessSnapshotResult {
  parsed: ParsedGameSnapshot | null;
  error?: unknown;
}

export const processSnapshot = (
  raw: unknown,
  key: string | null,
  uid: string | undefined
): ProcessSnapshotResult => {
  if (!diagnosticsEnabled) return {parsed: readRealtimeRoom(raw, key, uid)};
  if (raw && Math.random() < 0.1)
    reportSnapshotSize(
      new TextEncoder().encode(JSON.stringify(raw)).byteLength
    );

  breadcrumbOnce("firebase", "snapshot_received", {hasData: !!raw}, 2000);

  const startParse = performance.now();
  const parsedGame = withSpanMin("parse_snapshot", 8, () =>
    readRealtimeRoom(raw, key, uid)
  );

  reportParseTime(performance.now() - startParse);

  if (!parsedGame) {
    breadcrumb("navigation", "invalid_game_redirect");
    return {parsed: null};
  }

  return {parsed: parsedGame};
};
