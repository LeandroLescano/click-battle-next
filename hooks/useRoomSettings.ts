import {get, getDatabase, ref} from "firebase/database";
import {useEffect, useRef, useState} from "react";

import {DEFAULT_VALUES} from "resources/constants";

const fallback = 10;

// Share the last known value between creation and settings within this tab.
// A direct room visit has no creation step, so it needs its own first read.
let cached: number | undefined;
export function useRoomCapacity(active: boolean, refresh = false) {
  const [capacity, setCapacity] = useState(cached ?? fallback);
  useEffect(() => {
    if (!active) return;
    if (!refresh && cached !== undefined) {
      setCapacity(cached);
      return;
    }
    let disposed = false;
    void get(ref(getDatabase(), "config/maxUsers"))
      .then((snapshot) => {
        const next: unknown = snapshot.val();
        if (
          !disposed &&
          typeof next === "number" &&
          Number.isSafeInteger(next) &&
          next >= DEFAULT_VALUES.MIN_USERS
        ) {
          cached = next;
          setCapacity(next);
        }
      })
      .catch(() => {
        /* Config is optional. Preserve the last usable capacity. */
      });
    return () => {
      disposed = true;
    };
  }, [active, refresh]);
  return capacity;
}

export function useSettingsPanel(
  open: boolean,
  setOpen: (value: boolean) => void
) {
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = panel.current;
    if (!open || !element) return;
    const trigger = document.activeElement;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !element.contains(event.target))
        setOpen(false);
    };
    const dismiss = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.key === "Tab" && element.contains(document.activeElement)) {
        const targets = Array.from(
          element.querySelectorAll<HTMLElement>(
            "button,input,select,textarea,a[href],[tabindex]"
          )
        ).filter(
          (control) =>
            control.tabIndex >= 0 &&
            !control.matches(":disabled") &&
            control.getClientRects().length
        );
        const first = targets[0],
          last = targets[targets.length - 1];
        if (!first || !last) return;
        if (
          event.shiftKey
            ? document.activeElement === first
            : document.activeElement === last
        ) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        if (trigger instanceof HTMLElement && trigger.isConnected)
          trigger.focus({preventScroll: true});
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", dismiss);
    element.scrollTop = 0;
    element.querySelector("button")?.focus({preventScroll: true});
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", dismiss);
      if (
        element.contains(document.activeElement) &&
        trigger instanceof HTMLElement &&
        trigger.isConnected
      )
        trigger.focus({preventScroll: true});
    };
  }, [open, setOpen]);
  return panel;
}
