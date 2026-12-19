import { type HTMLAttributes, useId } from "react";
import { text } from "./styles";

/**
 * A labeled text field (design Invite person modal): the label above, the input, then the error
 * in place (input `aria-invalid`) or a hint. The label holds the input, so a click focuses it.
 */
export function TextField({
  label,
  value,
  onChange,
  placeholder,
  error,
  hint,
  inputMode,
  maxLength,
  readOnly = false,
}: {
  label: string;
  value: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  error?: string;
  hint?: string;
  inputMode?: HTMLAttributes<HTMLInputElement>["inputMode"];
  maxLength?: number;
  readOnly?: boolean;
}) {
  const noteId = useId();
  const note = error ?? hint;
  return (
    <label
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-xs)",
        alignSelf: "stretch",
        textAlign: "start",
      }}
    >
      <span style={{ ...text("subhead"), color: "var(--color-ink-muted)" }}>{label}</span>
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        inputMode={inputMode}
        maxLength={maxLength}
        readOnly={readOnly}
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? noteId : undefined}
        onChange={(event) => onChange?.(event.target.value)}
        style={{
          ...text("body"),
          padding: "var(--space-md)",
          borderRadius: "var(--radius-md)",
          border: `1px solid ${error ? "var(--color-danger)" : "var(--color-separator)"}`,
          background: "var(--color-surface)",
          color: "var(--color-ink)",
        }}
      />
      {note ? (
        <span
          id={noteId}
          style={{
            ...text("footnote"),
            color: error ? "var(--color-danger)" : "var(--color-ink-muted)",
          }}
        >
          {note}
        </span>
      ) : null}
    </label>
  );
}
