import {Field, Label, Switch as HeadLessSwitch} from "@headlessui/react";
import React from "react";
import {useTranslation} from "react-i18next";
import {twMerge} from "tailwind-merge";

import {SwitchProps} from "./types";

export const Switch = ({
  label,
  className,
  labelClassName,
  containerClassName,
  ...rest
}: SwitchProps) => {
  const {t} = useTranslation();

  return (
    <Field className={containerClassName}>
      {label && (
        <Label
          className={twMerge(
            "flex min-h-11 items-center text-lg font-medium text-primary-700 dark:text-primary-100 cursor-pointer",
            labelClassName
          )}
        >
          {label}
        </Label>
      )}
      <HeadLessSwitch
        className={twMerge(
          "group relative flex h-11 w-20 shrink-0 cursor-pointer items-center rounded-full bg-slate-600 p-1.5 text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-400 data-[checked]:bg-primary-500 disabled:cursor-default motion-reduce:transition-none",
          className
        )}
        {...rest}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none inline-block size-8 translate-x-0 rounded-full bg-white ring-0 shadow-lg transition duration-200 ease-in-out motion-reduce:transition-none group-data-[checked]:translate-x-9 relative"
        ></span>
        <span
          aria-hidden="true"
          className="absolute right-2 w-8 text-center text-lg font-semibold group-data-[checked]:left-2 group-data-[checked]:right-auto"
        >
          {rest.checked ? t("Yes") : t("No")}
        </span>
      </HeadLessSwitch>
    </Field>
  );
};
