// "You hear from us when" on the inbox with nothing in it (B354): only what the API really sends this person.
import type { BusinessActions, PermissionKey } from "@jovi/shared";
import type { IconName } from "@jovi/ui";
import { t } from "../../i18n";

export interface HearRow {
  icon: IconName;
  title: string;
  line?: string;
}

/** What a business sends to who sees every job, then to who takes jobs. Neither: nothing. */
export function hearRows(actions: BusinessActions): HearRow[] {
  const can = (action: PermissionKey) =>
    Object.values(actions).some((list) => list.includes(action));
  const owner: HearRow[] = [
    {
      icon: "briefcase",
      title: t("notifications.hear.taken"),
      line: t("notifications.hear.takenLine"),
    },
    {
      icon: "check",
      title: t("notifications.hear.closed"),
      ...(can("balance.view_all") && { line: t("notifications.hear.closedLine") }),
    },
    { icon: "undo", title: t("notifications.hear.back"), line: t("notifications.hear.backLine") },
  ];
  const tech: HearRow[] = [
    { icon: "bell", title: t("notifications.hear.offer"), line: t("notifications.hear.offerLine") },
    {
      icon: "calendar",
      title: t("notifications.hear.changed"),
      line: t("notifications.hear.changedLine"),
    },
    { icon: "wallet", title: t("notifications.hear.week"), line: t("notifications.hear.weekLine") },
  ];
  return [...(can("job.view_all") ? owner : []), ...(can("job.accept") ? tech : [])];
}
