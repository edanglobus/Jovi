import type { ReactNode } from "react";
import {
  card,
  cardTitle,
  chip,
  chipRow,
  fieldset,
  inputStyle,
  labelText,
  note,
  problem,
  sectionTitle,
} from "./looks";

/** A field's problem under it; `data-error` carries the body path. */
export function Problem({ path, message }: { path: string; message: string | undefined }) {
  if (!message) return null;
  return (
    <p data-error={path} role="alert" style={problem}>
      {message}
    </p>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return children ? <p style={note}>{children}</p> : null;
}

/** A labelled text input; `field` marks it as one of the drawer's fields, in screen order. */
export function TextInput({
  field,
  name,
  label,
  value,
  onChange,
  error,
  path = name,
  type = "text",
  placeholder,
  inputMode,
  autoComplete = "off",
  children,
}: {
  field?: string;
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | undefined;
  path?: string;
  type?: "text" | "tel" | "email";
  placeholder?: string | undefined;
  inputMode?: "text" | "tel" | "email" | "decimal" | "numeric";
  autoComplete?: string;
  children?: ReactNode;
}) {
  return (
    <div
      data-field={field}
      style={{ display: "flex", flexDirection: "column", gap: "var(--space-xs)" }}
    >
      <label style={{ display: "flex", flexDirection: "column", gap: "var(--space-xs)" }}>
        <span style={labelText}>{label}</span>
        <input
          name={name}
          type={type}
          placeholder={placeholder || undefined}
          inputMode={inputMode}
          autoComplete={autoComplete}
          value={value}
          aria-invalid={error ? true : undefined}
          onChange={(event) => onChange(event.target.value)}
          style={inputStyle(Boolean(error))}
        />
      </label>
      {children}
      <Problem path={path} message={error} />
    </div>
  );
}

export interface ChipChoice {
  id: string;
  label: string;
  selected: boolean;
}

/** A titled row of chips (When). */
export function ChipGroup({
  field,
  path = field ?? "",
  legend,
  choices,
  onPick,
  error,
  state,
  children,
}: {
  /** One of the drawer's own fields (screen order); a custom field leaves it out. */
  field?: string;
  path?: string;
  legend: string;
  choices: readonly ChipChoice[];
  onPick: (id: string) => void;
  error?: string | undefined;
  /** Shown in place of the chips (loading, failed, none). */
  state?: ReactNode;
  /** Shown after the chips. */
  children?: ReactNode;
}) {
  return (
    <fieldset data-field={field} style={fieldset}>
      <legend style={sectionTitle}>{legend}</legend>
      {state ?? (
        <div style={chipRow}>
          {choices.map((choice) => (
            <button
              key={choice.id}
              type="button"
              aria-pressed={choice.selected}
              onClick={() => onPick(choice.id)}
              style={chip(choice.selected)}
            >
              {choice.label}
            </button>
          ))}
        </div>
      )}
      {children}
      <Problem path={path} message={error} />
    </fieldset>
  );
}

/** One of the drawer's cards (design: Customer, Job, Who gets it). */
/** `line`: a read-only line under the title (B187), apart from it for a screen reader too. */
export function Card({
  title,
  line,
  children,
}: {
  title: string;
  line?: string;
  children: ReactNode;
}) {
  return (
    <section style={card}>
      <h3 style={cardTitle}>{title}</h3>
      {line ? (
        <>
          {" "}
          <p style={note}>{line}</p>
        </>
      ) : null}
      {children}
    </section>
  );
}
