// Web ProgressBar (design v4 web-today-get-started): how far a checklist is. The words beside it say
// the same, so it shows none of its own.

export type ProgressBarProps = {
  /** Names it for screen readers. */
  label: string;
  /** How many are done, from 0 to `max`. */
  value: number;
  max: number;
};

export function ProgressBar({ label, value, max }: ProgressBarProps) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuenow={value}
      aria-valuemax={max}
      className="m-0 h-1.5 overflow-clip rounded-full bg-bg-selected"
    >
      <div
        className="h-full rounded-full bg-text-primary transition-[width] duration-300 ease-out motion-reduce:transition-none"
        style={{ width: `${(value / max) * 100}%` }}
      />
    </div>
  );
}
