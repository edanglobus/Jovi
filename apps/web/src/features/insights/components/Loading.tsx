import { t } from "../../../i18n";
import { text } from "../../ui";
import { CardsLoading } from "./CardsRow";

/** "Calculating revenue…" above what is still loading. */
export function CalculatingLine() {
  return (
    <p role="status" style={{ ...text("subhead"), margin: 0, color: "var(--color-ink-muted)" }}>
      {t("insights.loading")}
    </p>
  );
}

/** 07 Loading: five skeleton tiles under "Calculating revenue…". */
export function InsightsLoading() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
      <CalculatingLine />
      <CardsLoading kind="tile" count={5} blockSize={96} minWidth={160} />
    </div>
  );
}
