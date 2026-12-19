import { HistoryLink } from "../../features/history";
import { InsightsLink } from "../../features/insights";
import { BalanceCards } from "../../features/money";
import { SettleUpsLink } from "../../features/settle-ups";
import { TabScreen } from "../../features/shell";

export default function MoneyTab() {
  return (
    <TabScreen tab="money">
      <InsightsLink />
      <HistoryLink />
      <SettleUpsLink />
      <BalanceCards />
    </TabScreen>
  );
}
