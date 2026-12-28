import type {WebSocketRoute} from "@playwright/test";

type Packet = {
  t?: string;
  d?: {
    a?: string;
    r?: number;
    b?: {p?: string; s?: string; d?: unknown};
  };
};

// The RTDB SDK prefixes a long JSON message with a decimal segment count.
// Hold the header with its payload so a delayed packet cannot consume the
// next message. Keep the two directions and individual sockets independent.
export function inspectDatabaseMessages(
  source: Pick<WebSocketRoute, "onMessage">,
  destination: Pick<WebSocketRoute, "send">,
  inspect: (packet: Packet, forward: () => void) => void
) {
  let remaining = 0;
  let pending: string[] = [];
  source.onMessage((frame) => {
    if (typeof frame !== "string") {
      destination.send(frame);
      return;
    }
    if (remaining > 0) {
      pending.push(frame);
      if (--remaining > 0) return;
      const parts = pending;
      pending = [];
      const packet = JSON.parse(parts.slice(1).join("")) as Packet;
      inspect(packet, () => {
        for (const part of parts) destination.send(part);
      });
      return;
    }
    if (/^[1-9]\d{0,5}$/.test(frame)) {
      remaining = Number(frame);
      pending = [frame];
      return;
    }
    const forward = () => destination.send(frame);
    if (frame.startsWith("{")) inspect(JSON.parse(frame) as Packet, forward);
    else forward(); // Includes the keepalive "0".
  });
}
