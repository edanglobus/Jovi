import { SMS_CODE_LENGTH } from "@jovi/shared";
import { authStyles } from "./styles";

interface CodeBoxesProps {
  digits: string;
  onChange: (typed: string) => void;
  hasError: boolean;
  disabled: boolean;
  label: string;
}

const BOXES = Array.from({ length: SMS_CODE_LENGTH }, (_, index) => index);

/** Six boxes over one clear input, so typing, paste and the browser's code fill all work. */
export function CodeBoxes({ digits, onChange, hasError, disabled, label }: CodeBoxesProps) {
  const box = hasError ? { ...authStyles.codeBox, ...authStyles.codeBoxError } : authStyles.codeBox;
  return (
    <div style={authStyles.codeRow}>
      {BOXES.map((index) => (
        <span key={index} style={box}>
          {digits[index] ?? ""}
        </span>
      ))}
      <input
        value={digits}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        // biome-ignore lint/a11y/noAutofocus: the code step has one field, focus saves a click
        autoFocus
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={SMS_CODE_LENGTH}
        aria-label={label}
        aria-invalid={hasError}
        style={authStyles.codeInput}
      />
    </div>
  );
}
