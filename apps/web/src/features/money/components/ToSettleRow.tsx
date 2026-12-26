import type { JobsToSettle } from "@jovi/shared";
import { AppLink, cardStyle, Icon, muted, text } from "../../ui";
import { toSettleRow } from "../jobs-to-settle";
import { JOBS_TO_SETTLE_HREF } from "../url";

/** "14 jobs to settle": the way from Money to the list (B670). No count until it is read. */
export function ToSettleRow({ list }: { list: JobsToSettle | undefined }) {
  const { title, line } = toSettleRow(list);
  return (
    <AppLink
      href={JOBS_TO_SETTLE_HREF}
      style={{
        ...cardStyle,
        flexDirection: "row",
        alignItems: "center",
        gap: "var(--space-md)",
        borderRadius: "var(--radius-lg)",
        color: "var(--color-ink)",
        textDecoration: "none",
      }}
    >
      <span
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: "var(--radius-full)",
          background: "var(--color-accent-soft)",
          color: "var(--color-accent)",
          inlineSize: 40,
          blockSize: 40,
          flexShrink: 0,
        }}
      >
        <Icon name="list-checks" />
      </span>
      <span style={{ display: "flex", flexDirection: "column", flex: 1, minInlineSize: 0 }}>
        <span style={{ ...text("body"), fontWeight: 500 }}>{title}</span>
        {line ? <span style={muted}>{line}</span> : null}
      </span>
      <Icon name="chevron-forward" />
    </AppLink>
  );
}
