import {InputHTMLAttributes, Ref} from "react";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  inputRef?: Ref<HTMLInputElement>;
  label?: string;
  description?: string;
  descriptionClassName?: string;
  labelClassName?: string;
  containerClassName?: string;
}
