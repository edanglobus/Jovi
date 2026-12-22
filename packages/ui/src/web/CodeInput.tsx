// Web CodeInput (design v4 login): boxes drawn over one clear input, so typing, paste and the
// browser's code fill all work.
import { cn } from "./cn";

export type CodeInputProps = {
  /** Names the input for screen readers. */
  label: string;
  /** How many digits. */
  length: number;
  value: string;
  onChange: (typed: string) => void;
  invalid?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
};

export function CodeInput({
  label,
  length,
  value,
  onChange,
  invalid = false,
  disabled,
  autoFocus,
}: CodeInputProps) {
  const next = Math.min(value.length, length - 1);
  return (
    <div className="group relative flex gap-2 font-sans">
      {Array.from({ length }, (_, index) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: a box is its place in the code
          key={index}
          className={cn(
            "box-border flex h-14 min-w-0 flex-1 items-center justify-center rounded-control border border-border-strong bg-bg-surface text-heading-2 text-text-primary tabular-nums",
            index === next &&
              "group-focus-within:border-border-brand group-focus-within:ring-4 group-focus-within:ring-focus-ring",
            invalid && "border-status-danger",
            disabled && "opacity-50",
          )}
        >
          {value[index] ?? ""}
        </span>
      ))}
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        // biome-ignore lint/a11y/noAutofocus: the caller asks for it, on a step with one field
        autoFocus={autoFocus}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={length}
        aria-label={label}
        aria-invalid={invalid ? true : undefined}
        className="absolute inset-0 m-0 box-border size-full cursor-text border-0 p-0 text-body opacity-0"
      />
    </div>
  );
}
