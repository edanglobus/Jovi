import { BalanceCards } from "../../features/money";
import { TabScreen } from "../../features/shell";

export default function MoneyTab() {
  return (
    <TabScreen tab="money">
      <BalanceCards />
    </TabScreen>
  );
}
