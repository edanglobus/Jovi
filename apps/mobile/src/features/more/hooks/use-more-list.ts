import { useSignedIn } from "../../auth";
import { canOpenCalendar } from "../../calendar";
import { showCustomersButton, useCustomerCount } from "../../customers";
import { historyLookBack } from "../../history";
import { insightsLookBack, useMonthSoFar } from "../../insights";
import { useMyName } from "../../me";
import { useMoneyWaiting } from "../../money";
import { hasScheduleRow } from "../../my-schedule";
import { useBusinessNames } from "../../shell";
import { useTeamRow } from "../../team";
import { moreRows } from "../more-rows";

/** Who is logged in, and what they may open. */
export function useMoreList() {
  const signedIn = useSignedIn();
  const businesses = signedIn?.businesses ?? {};
  const hasCustomers = showCustomersButton(businesses);
  const names = useBusinessNames(signedIn?.userId ?? "", signedIn !== null);
  const count = useCustomerCount(hasCustomers);
  const { toCollect } = useMoneyWaiting(true);
  const thisMonth = useMonthSoFar();
  const insights = insightsLookBack(businesses);
  return {
    name: useMyName(),
    business: names?.map(({ name }) => name).join(", ") || null,
    groups: moreRows({
      toCollect,
      customers: hasCustomers ? { count } : null,
      team: useTeamRow(),
      insights: insights && { ...insights, value: thisMonth },
      schedule:
        canOpenCalendar(businesses) && hasScheduleRow(businesses) ? { href: "/my-schedule" } : null,
      history: historyLookBack(businesses),
    }),
  };
}
