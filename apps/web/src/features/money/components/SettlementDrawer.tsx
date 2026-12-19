import type { Settlement } from "@jovi/shared";
import { t } from "../../../i18n";
import { Drawer, ErrorState, LoadingState, text } from "../../ui";
import type { SettlementView } from "../hooks/use-money";
import { settlementAmount, settlementTitle } from "../money";
import { LineList } from "./LineList";

/**
 * An old settlement, read-only (v0-acceptance "An old settlement opens read-only"): its amount
 * and lines, no button that changes anything.
 */
export function SettlementDrawer({
  settlement,
  name,
  view,
  timeZone,
  onClose,
}: {
  settlement: Settlement | undefined;
  name: string;
  view: SettlementView;
  timeZone: string | null;
  onClose: () => void;
}) {
  if (!settlement || timeZone === null) return null;
  return (
    <Drawer open title={settlementTitle(name, settlement.closedAt, timeZone)} onClose={onClose}>
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
        <p style={{ ...text("title2"), margin: 0, color: "var(--color-ink)" }}>
          {settlementAmount(settlement.amountCents)}
        </p>
        {view.state === "loading" ? <LoadingState label={t("money.settlement.loading")} /> : null}
        {view.state === "error" ? (
          <ErrorState title={t("money.settlement.error")} onRetry={view.onRetry} />
        ) : null}
        {view.data ? <LineList entries={view.data.entries} timeZone={timeZone} /> : null}
      </div>
    </Drawer>
  );
}
