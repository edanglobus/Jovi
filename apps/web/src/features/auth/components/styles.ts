// Styles of the bare setup card and its fields (B348 moves them to v4). Colors and sizes only from tokens.css variables.
import type { CSSProperties } from "react";

const text = (size: string, weight: string): CSSProperties => ({
  fontFamily: "var(--font-family)",
  fontSize: `var(--text-${size}-font-size)`,
  fontWeight: `var(--text-${weight}-font-weight)`,
});

export const authStyles = {
  page: {
    minHeight: "100vh",
    boxSizing: "border-box",
    padding: "var(--space-xxxl)",
    background: "var(--color-background)",
    color: "var(--color-ink)",
    fontFamily: "var(--font-family)",
  },
  logo: { ...text("title2", "title2"), margin: 0, color: "var(--color-ink)" },
  card: {
    maxWidth: 440,
    margin: "var(--space-xxxl) auto 0",
    padding: "var(--space-xxxl)",
    borderRadius: "var(--radius-lg)",
    border: "1px solid var(--color-separator)",
    background: "var(--color-surface)",
    display: "flex",
    flexDirection: "column",
    gap: "var(--space-lg)",
  },
  form: { display: "flex", flexDirection: "column", gap: "var(--space-md)" },
  title: { ...text("title1", "title1"), margin: 0 },
  subtitle: { ...text("callout", "callout"), margin: 0, color: "var(--color-ink-muted)" },
  label: { ...text("subhead", "subhead"), color: "var(--color-ink-muted)" },
  field: {
    display: "flex",
    alignItems: "center",
    gap: "var(--space-sm)",
    padding: "var(--space-md) var(--space-lg)",
    borderRadius: "var(--radius-sm)",
    border: "1px solid var(--color-separator)",
    background: "var(--color-surface)",
  },
  fieldError: { border: "1px solid var(--color-danger)" },
  input: {
    ...text("body", "body"),
    flex: 1,
    border: "none",
    outline: "none",
    background: "transparent",
    color: "var(--color-ink)",
  },
  button: {
    ...text("headline", "headline"),
    padding: "var(--space-md) var(--space-lg)",
    borderRadius: "var(--radius-sm)",
    border: "none",
    background: "var(--color-accent-fill)",
    color: "var(--color-accent-fill-ink)",
    cursor: "pointer",
  },
  link: {
    ...text("subhead", "subhead"),
    padding: 0,
    border: "none",
    background: "transparent",
    color: "var(--color-accent)",
    cursor: "pointer",
  },
  note: { ...text("footnote", "footnote"), margin: 0, color: "var(--color-ink-faint)" },
  error: { ...text("footnote", "footnote"), margin: 0, color: "var(--color-danger)" },
} satisfies Record<string, CSSProperties>;
