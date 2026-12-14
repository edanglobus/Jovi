import type { ReactNode } from "react";
import { text } from "./styles";

/** Top of every page (Figma PageHeader): title, optional subtitle, actions at the inline end. */
export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <header
      style={{
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: "var(--space-lg)",
        marginBlockEnd: "var(--space-xl)",
      }}
    >
      <div>
        <h1 style={{ ...text("title1"), margin: 0, color: "var(--color-ink)" }}>{title}</h1>
        {subtitle ? (
          <p style={{ ...text("subhead"), margin: 0, color: "var(--color-ink-muted)" }}>
            {subtitle}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)" }}>
          {actions}
        </div>
      ) : null}
    </header>
  );
}
