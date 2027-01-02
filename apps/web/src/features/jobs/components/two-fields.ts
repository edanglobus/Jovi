// Two money fields side by side, one under the other where the panel is narrow.
export const TWO = {
  display: "grid",
  gap: "var(--space-md)",
  alignItems: "start",
  gridTemplateColumns: "repeat(auto-fit, minmax(min(160px, 100%), 1fr))",
} as const;
