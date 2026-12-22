import { StatStrip } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { text } from "../../ui";
import { type InsightTile, newsTone } from "../insights";
import { CardsLoading } from "./CardsRow";

/** The five numbers of This month, each with its change against last month. */
export function MonthNumbers({ tiles }: { tiles: InsightTile[] }) {
  return (
    <StatStrip
      items={tiles.map(({ label, value, change }) => {
        const lineTone = change ? newsTone(change.news) : undefined;
        return {
          label,
          value,
          ...(change && { line: change.text }),
          ...(lineTone && { lineTone }),
        };
      })}
    />
  );
}

/** "Calculating revenue…" above what is still loading. */
export function CalculatingLine() {
  return (
    <p role="status" style={{ ...text("subhead"), margin: 0, color: "var(--color-ink-muted)" }}>
      {t("insights.loading")}
    </p>
  );
}

/** 07 Loading: five skeleton tiles under "Calculating revenue…". */
export function MonthNumbersLoading() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
      <CalculatingLine />
      <CardsLoading kind="tile" count={5} blockSize={96} minWidth={160} />
    </div>
  );
}
