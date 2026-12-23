// The default tech share's field and its − and + (B474), in Settings and setup (B472). Each page sets
// them in its own line.
import { Icon } from "@jovi/ui/web";
import { t } from "../../i18n";
import { stepPercent } from "./percent-step";
import { SHARE_STEP, shareOf } from "./tech-share";
import "./share-input.css";

/** Typed text with a % after it, one number to the eye. */
export function ShareField({
  label,
  value,
  readOnly,
  onChange,
  errorId,
}: {
  label: string;
  value: string;
  readOnly: boolean;
  onChange: (value: string) => void;
  /** The line that says what is wrong; none when it is right. */
  errorId: string | undefined;
}) {
  return (
    <label className="share-field" data-wrong={errorId ? "" : undefined}>
      <span className="share-hidden">{label}</span>
      <input
        inputMode="numeric"
        autoComplete="off"
        maxLength={5}
        value={value}
        readOnly={readOnly}
        // As wide as its digits, so the % stays by them.
        size={1}
        style={{ inlineSize: `${Math.max(1, value.length)}ch` }}
        onChange={({ target }) => onChange(target.value.replace("%", ""))}
        aria-invalid={errorId ? true : undefined}
        aria-describedby={errorId}
      />
      <span aria-hidden="true">%</span>
    </label>
  );
}

/** − or +, by 5 from what is typed; from `saved` when that is no share. */
export function ShareStep({
  way,
  value,
  saved,
  disabled,
  onChange,
}: {
  way: "lower" | "raise";
  value: string;
  saved: number;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const by = way === "lower" ? -SHARE_STEP : SHARE_STEP;
  return (
    <button
      type="button"
      aria-label={t(way === "lower" ? "ui.percent.lower" : "ui.percent.raise")}
      className="share-step"
      disabled={disabled}
      onClick={() => onChange(String(stepPercent(shareOf(value) ?? saved, by)))}
    >
      <Icon name={way === "lower" ? "minus" : "plus"} size={18} />
    </button>
  );
}
