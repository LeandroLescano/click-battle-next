import {useId, useState} from "react";
import {useTranslation} from "react-i18next";

import {Empty} from "icons/Hearts/Empty";
import {Full} from "icons/Hearts/Full";
import {Half} from "icons/Hearts/Half";
import {RATING} from "resources/constants";

interface Props {
  value: number;
  onSelect: (value: number) => void;
  disabled: boolean;
}

// The two halves are real radio inputs. Pointer, touch and arrow keys select
// the same ten values without relying on a previous mousemove event.
export const RatingStars = ({value, onSelect, disabled}: Props) => {
  const {t} = useTranslation();
  const name = useId();
  const [hover, setHover] = useState(0);
  const preview = hover || value;
  return (
    <fieldset className="min-w-0" disabled={disabled}>
      <legend className="sr-only">{t("Choose a rating")}</legend>
      <p className="text-center text-lg md:text-2xl font-bold text-primary-700 dark:text-primary-100">
        {t(RATING[preview])} {preview ? preview + " / 5" : null}
      </p>
      <div
        className="mt-2 flex justify-center gap-0.5 sm:gap-2 text-primary-500 dark:text-primary-100"
        onPointerLeave={() => setHover(0)}
      >
        {[1, 2, 3, 4, 5].map((position) => {
          const Icon =
            preview >= position
              ? Full
              : preview === position - 0.5
                ? Half
                : Empty;
          return (
            <div
              key={position}
              className="relative flex items-center justify-center size-12 md:size-14 focus-within:outline focus-within:outline-2 rounded-md"
            >
              <span aria-hidden="true">
                <Icon color="currentColor" />
              </span>
              {[position - 0.5, position].map((score) => (
                <input
                  key={score}
                  type="radio"
                  name={name}
                  value={score}
                  checked={score === value}
                  onPointerEnter={(event) => {
                    if (event.pointerType === "mouse") setHover(score);
                  }}
                  onKeyDown={() => setHover(0)}
                  onChange={() => {
                    setHover(0);
                    onSelect(score);
                  }}
                  aria-label={score + " / 5 · " + t(RATING[score])}
                  className={
                    "absolute inset-y-0 h-full w-1/2 m-0 opacity-0 cursor-pointer " +
                    (score === position ? "right-0" : "left-0")
                  }
                />
              ))}
            </div>
          );
        })}
      </div>
    </fieldset>
  );
};
