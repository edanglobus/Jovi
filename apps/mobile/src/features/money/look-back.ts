// The ways to months and settle-ups that are over (design v4 phone-money). Each feature says if its row shows.
import type { BusinessActions } from "@jovi/shared";
import { historyLookBack } from "../history";
import { insightsLookBack, myMonthLookBack } from "../insights";
import { mySettleUpsLookBack, settleUpsLookBack } from "../settle-ups";

/** The ways back this person has. `isTech`: My month is a tab of its own, so it has no row. */
export function lookBackRows(businesses: BusinessActions, isTech = false) {
  return [
    insightsLookBack(businesses),
    isTech ? null : myMonthLookBack(businesses),
    historyLookBack(businesses),
    settleUpsLookBack(businesses),
    mySettleUpsLookBack(businesses),
  ].filter((row) => row !== null);
}
