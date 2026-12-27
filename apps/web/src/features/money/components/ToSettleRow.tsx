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
        borderRadius: 20,
        color: "var(--color-ink)",
        textDecoration: "none",
      }}
    >
      <span style={{ display: "flex", color: "var(--color-fg-icon)" }}>
        <Icon name="list-checks" />
      </span>
      <span style={{ display: "flex", flexDirection: "column", flex: 1, minInlineSize: 0 }}>
        <span style={{ ...text("body"), fontWeight: 500 }}>{title}</span>
        {line ? <span style={muted}>{line}</span> : null}
      </span>
      <span style={{ display: "flex", color: "var(--color-fg-icon)" }}>
        <Icon name="chevron-forward" />
      </span>
    </AppLink>
  );
}
