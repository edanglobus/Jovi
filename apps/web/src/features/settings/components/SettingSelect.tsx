import { type ReactNode, useId } from "react";

/** A labeled list of choices in an open row, looking like the web door's Input. */
export function SettingSelect({
  label,
  hideLabel = false,
  value,
  onChange,
  children,
}: {
  label: string;
  hideLabel?: boolean;
  value: string;
  onChange: (value: string) => void;
  /** `<option>`s. */
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className="settings-field">
      <label htmlFor={id} className={hideLabel ? "settings-hidden" : undefined}>
        {label}
      </label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
        {children}
      </select>
    </div>
  );
}
