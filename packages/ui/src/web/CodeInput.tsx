// Web CodeInput (design v4 login): boxes drawn over one clear input, so typing, paste and the
// browser's code fill all work.
import { useId } from "react";
import { cn } from "./cn";

export type CodeInputProps = {
  /** Names the input for screen readers. */
  label: string;
  /** How many digits. */
  length: number;
  value: string;
  onChange: (typed: string) => void;
  /** Error text under the boxes; marks the input invalid and is read out at once. */
  error?: string | undefined;
  disabled?: boolean;
  autoFocus?: boolean;
};

export function CodeInput({
  label,
  length,
  value,
  onChange,
  error,
  disabled,
  autoFocus,
}: CodeInputProps) {
  const errorId = useId();
  const next = Math.min(value.length, length - 1);
  return (
    <div className="flex flex-col gap-1.5 font-sans">
      <div className="group relative flex gap-2">
        {Array.from({ length }, (_, index) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: a box is its place in the code
            key={index}
            className={cn(
              "box-border flex h-14 min-w-0 flex-1 items-center justify-center rounded-control border border-border-strong bg-bg-surface text-heading-2 text-text-primary tabular-nums",
              index === next &&
                "group-focus-within:border-border-brand group-focus-within:ring-4 group-focus-within:ring-focus-ring",
              error && "border-status-danger",
              disabled && "opacity-50",
            )}
          >
            {value[index] ?? ""}
          </span>
        ))}
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          // `maxLength` would cut "482 193" before its space goes.
          onPaste={(event) => {
            event.preventDefault();
            onChange(event.clipboardData.getData("text").replace(/\D/g, "").slice(0, length));
          }}
          disabled={disabled}
          // biome-ignore lint/a11y/noAutofocus: the caller asks for it, on a step with one field
          autoFocus={autoFocus}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={length}
          aria-label={label}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="absolute inset-0 m-0 box-border size-full cursor-text border-0 p-0 text-body opacity-0"
        />
      </div>
      {error ? (
        <p id={errorId} role="alert" className="m-0 text-caption text-status-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
