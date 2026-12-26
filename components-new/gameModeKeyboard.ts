import type {KeyboardEvent} from "react";

// Both mode controls use automatic selection as keyboard focus moves.
export function moveModeFocus(event: KeyboardEvent<HTMLButtonElement>) {
  const {currentTarget, key} = event;
  const group = currentTarget.parentElement;
  if (!group || event.altKey || event.ctrlKey || event.metaKey) return;
  const options = Array.from(
    group.querySelectorAll<HTMLButtonElement>("button")
  );
  const index = options.indexOf(currentTarget);
  const isRadio = currentTarget.getAttribute("role") === "radio";
  let target: number;
  if (key === "Home") target = 0;
  else if (key === "End") target = options.length - 1;
  else if (key === "ArrowRight" || (isRadio && key === "ArrowDown"))
    target = (index + 1) % options.length;
  else if (key === "ArrowLeft" || (isRadio && key === "ArrowUp"))
    target = (index + options.length - 1) % options.length;
  else return;
  event.preventDefault();
  options[target]?.focus();
  options[target]?.click();
}
