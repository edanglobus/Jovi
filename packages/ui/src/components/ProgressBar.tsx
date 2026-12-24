// Phone ProgressBar (design/v4/v0-release/phone-get-started.png): how far a checklist is. The words
// beside it say the same, so it shows none of its own.
import { View } from "react-native";

export type ProgressBarProps = {
  /** Names it for screen readers. */
  label: string;
  /** How many are done, from 0 to `max`. */
  value: number;
  max: number;
  /** One piece for each of a small `max`, so the ones to go can be counted. */
  steps?: boolean;
};

export function ProgressBar({ label, value, max, steps = false }: ProgressBarProps) {
  return (
    <View
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuenow={value}
      aria-valuemax={max}
      className={steps ? "h-3 flex-row gap-1" : "h-1.5 overflow-hidden rounded-full bg-bg-selected"}
    >
      {steps ? (
        Array.from({ length: max }, (_, index) => index + 1).map((step) => (
          <View
            key={step}
            className={`flex-1 rounded-[4px] ${step <= value ? "bg-chart-kept" : "bg-border-default"}`}
          />
        ))
      ) : (
        <View
          className="h-full rounded-full bg-text-primary"
          style={{ width: `${(value / max) * 100}%` }}
        />
      )}
    </View>
  );
}
