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
  // At large text sizes the two ranking tabs may occupy separate rows.
  const vertical =
    isRadio ||
    ((key === "ArrowUp" || key === "ArrowDown") &&
      options.some((option) => option.offsetTop !== currentTarget.offsetTop));
  let target: number;
  if (key === "Home") target = 0;
  else if (key === "End") target = options.length - 1;
  else if (key === "ArrowRight" || (vertical && key === "ArrowDown"))
    target = (index + 1) % options.length;
  else if (key === "ArrowLeft" || (vertical && key === "ArrowUp"))
    target = (index + options.length - 1) % options.length;
  else return;
  event.preventDefault();
  options[target]?.focus();
  options[target]?.click();
}
