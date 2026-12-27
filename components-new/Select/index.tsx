import {
  Field,
  Label,
  Select as HeadLessSelect,
  Description
} from "@headlessui/react";
import {clsx} from "clsx";
import React from "react";
import {twMerge} from "tailwind-merge";

import {SelectProps} from "./types";

export const Select = ({
  label,
  description,
  className,
  descriptionClassName,
  containerClassName,
  labelClassName,
  ...rest
}: SelectProps) => {
  return (
    <Field className={containerClassName}>
      {label && (
        <Label
          className={twMerge(
            "text-lg font-medium text-primary-500 dark:text-primary-200",
            labelClassName
          )}
        >
          {label}
        </Label>
      )}
      <div className="relative">
        <HeadLessSelect
          className={twMerge(
            "cursor-pointer mt-1.5 md:mt-3 block w-full rounded-lg border dark:border-white/60 bg-primary-50 dark:bg-primary-700 py-1.5 px-6 text-base text-primary-700 dark:text-white appearance-none",
            className
          )}
          {...rest}
        />
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-3 size-3 -translate-y-1/2 text-primary-700 dark:text-white md:right-5 md:size-4"
          width="16"
          height="10"
          viewBox="0 0 16 10"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M1 1.5L8 8.5L15 1.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      {description && (
        <Description
          className={clsx("text-start text-sm mt-4", descriptionClassName)}
        >
          {description}
        </Description>
      )}
    </Field>
  );
};
