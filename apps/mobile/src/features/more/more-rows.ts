// What More lists, in order (B997, try page approved 2027-01-02): Money first, then each section the person may open.
// Each feature says who may open its page.
import type { IconName } from "@jovi/ui";
import type { Href } from "expo-router";
import { t } from "../../i18n";

export type MoreRow = { label: string; icon: IconName; href: Href; value: string | null };

export type MoreAccess = {
  /** "$1,240 to collect". */
  toCollect: string | null;
  customers: { count: string | null } | null;
  team: { href: Href; value: string | null } | null;
  insights: { href: Href; value: string | null } | null;
  /** Null for a tech too: their schedule is on the bar. */
  schedule: { href: Href } | null;
  history: { href: Href } | null;
};

export function moreRows(access: MoreAccess): MoreRow[][] {
  const { toCollect, customers, team, insights, schedule, history } = access;
  const row = (
    label: string,
    icon: IconName,
    to: { href: Href; value?: string | null } | null,
  ): MoreRow[] => (to ? [{ label, icon, href: to.href, value: to.value ?? null }] : []);
  return [
    [
      ...row(t("tabs.money"), "wallet", { href: "/money", value: toCollect }),
      ...row(
        t("customers.title"),
        "users",
        customers && { href: "/customers", value: customers.count },
      ),
      ...row(t("team.title"), "user", team),
      ...row(t("insights.title"), "chart", insights),
    ],
    [
      ...row(t("mySchedule.title"), "clock", schedule),
      ...row(t("more.pastMonths"), "list", history),
    ],
  ].filter((group) => group.length > 0);
}
