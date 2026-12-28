// A frame requested before a tab switch can run after visibility changes.
// Recheck at delivery and stop listening after the first completed attempt.
export function waitForAdSlot(
  attempt: () => boolean,
  page: EventTarget & Pick<Document, "visibilityState"> = document,
  frames: Pick<
    Window,
    "requestAnimationFrame" | "cancelAnimationFrame"
  > = window
) {
  let frame: number | undefined;
  let stopped = false;

  function cancelFrame() {
    if (frame !== undefined) frames.cancelAnimationFrame(frame);
    frame = undefined;
  }

  function stop() {
    stopped = true;
    cancelFrame();
    page.removeEventListener("visibilitychange", schedule);
  }

  function schedule() {
    if (stopped) return;
    cancelFrame();
    if (page.visibilityState !== "visible") return;
    frame = frames.requestAnimationFrame(() => {
      frame = undefined;
      if (!stopped && page.visibilityState === "visible" && attempt()) stop();
    });
  }

  page.addEventListener("visibilitychange", schedule);
  schedule();
  return {schedule, stop};
}
