import type { Settlement } from "@jovi/shared";
import { Drawer, DrawerAmount, DrawerSection } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { ErrorState, LoadingState } from "../../ui";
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
      <DrawerSection>
        <DrawerAmount>{settlementAmount(settlement.amountCents)}</DrawerAmount>
        {view.state === "loading" ? <LoadingState label={t("money.settlement.loading")} /> : null}
        {view.state === "error" ? (
          <ErrorState title={t("money.settlement.error")} onRetry={view.onRetry} />
        ) : null}
      </DrawerSection>
      {view.data ? (
        <DrawerSection title={t("money.settlement.lines")}>
          <LineList
            entries={view.data.entries}
            timeZone={timeZone}
            balanceCents={settlement.amountCents}
          />
        </DrawerSection>
      ) : null}
    </Drawer>
  );
}
