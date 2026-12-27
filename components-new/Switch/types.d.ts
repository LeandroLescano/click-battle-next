export interface SwitchProps {
  label?: string;
  labelClassName?: string;
  containerClassName?: string;
  className?: string;
  disabled?: boolean;
  checked?: boolean;
  onChange?: (checked: boolean) => void;
}
