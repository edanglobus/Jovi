// By technician (design This month): initial, name, jobs done and revenue per tech.
import type { MonthBreakdowns } from "@jovi/shared";
import { t } from "../../../i18n";
import { text } from "../../ui";
import { techRows } from "../breakdowns";
import { BreakdownCard, DrillBox, type Drills, oneLine } from "./BreakdownCard";

export function TechRevenueCard({
  lines,
  drills = {},
}: {
  lines: MonthBreakdowns["byTech"];
  drills?: Drills;
}) {
  return (
    <BreakdownCard title={t("insights.byTech")} subtitle={t("insights.byTechSubtitle")}>
      {techRows(lines).map((row, index) => (
        <DrillBox
          // One line per tech and at most one with no tech, so the id keeps rows apart.
          key={lines[index]?.techId ?? "none"}
          drill={drills[lines[index]?.techId ?? "none"]}
          style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}
        >
          <span
            aria-hidden="true"
            style={{
              ...text("footnote"),
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              inlineSize: 32,
              blockSize: 32,
              flexShrink: 0,
              borderRadius: "50%",
              background: "var(--color-accent-soft)",
              color: "var(--color-accent)",
            }}
          >
            {row.initial}
          </span>
          <div style={{ flex: 1, minInlineSize: 0, display: "flex", flexDirection: "column" }}>
            <span style={{ ...text("subhead"), ...oneLine, color: "var(--color-ink)" }}>
              {row.name}
            </span>
            <span style={{ ...text("footnote"), ...oneLine, color: "var(--color-ink-muted)" }}>
              {row.jobs}
            </span>
          </div>
          <span style={{ ...text("headline"), ...oneLine, color: "var(--color-ink)" }}>
            {row.amount}
          </span>
        </DrillBox>
      ))}
    </BreakdownCard>
  );
}
