import React, {useId} from "react";
import {twMerge} from "tailwind-merge";

import {InputProps} from "./types";

export const Input = ({
  inputRef,
  id,
  "aria-describedby": describedBy,
  label,
  description,
  className,
  descriptionClassName,
  labelClassName,
  containerClassName,
  ...rest
}: InputProps) => {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const hintId = description ? controlId + "-description" : undefined;
  const invalid =
    rest["aria-invalid"] === true || rest["aria-invalid"] === "true";
  return (
    <div className={containerClassName}>
      {label && (
        <label
          htmlFor={controlId}
          className={twMerge(
            "text-lg font-medium text-primary-500 dark:text-primary-200",
            labelClassName
          )}
        >
          {label}
        </label>
      )}
      <input
        id={controlId}
        aria-describedby={
          [describedBy, hintId].filter(Boolean).join(" ") || undefined
        }
        ref={inputRef}
        className={twMerge(
          "mt-1.5 md:mt-3 block w-full rounded-lg border dark:border-white/60 bg-primary-50 dark:bg-primary-700 py-1.5 px-3 md:px-6 text-base text-primary-700 placeholder:text-slate-600 dark:text-white dark:placeholder:text-primary-100",
          className
        )}
        {...rest}
      />
      {description && (
        <p
          id={hintId}
          key={invalid ? "error" : "hint"}
          role={invalid ? "alert" : undefined}
          className={twMerge("text-start text-sm mt-4", descriptionClassName)}
        >
          {description}
        </p>
      )}
    </div>
  );
};
