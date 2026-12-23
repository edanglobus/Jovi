import type { Settlement } from "@jovi/shared";
import { Drawer } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { ErrorState, LoadingState, text } from "../../ui";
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
  returnTo,
}: {
  settlement: Settlement;
  name: string;
  view: SettlementView;
  timeZone: string;
  onClose: () => void;
  returnTo: () => HTMLElement | null;
}) {
  return (
    <Drawer
      open
      modal={false}
      subject={settlement.id}
      title={settlementTitle(name, settlement.closedAt, timeZone)}
      closeLabel={t("ui.close")}
      returnTo={returnTo}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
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
