// "You hear from us when" on the inbox with nothing in it (B354): only what the API really sends this person.
import type { BusinessActions, PermissionKey } from "@jovi/shared";
import type { IconName } from "@jovi/ui";
import { t } from "../../i18n";

export interface HearRow {
  icon: IconName;
  title: string;
  line?: string;
}

/** Someone who sends jobs: the "Don't miss a job" page speaks to them as the office, not as a tech (B790). */
export const sendsJobs = (actions: BusinessActions): boolean =>
  Object.values(actions).some((list) => list.includes("job.assign"));

/** Each row by the permission the API sends that notice by; an owner has them all. None: nothing. */
export function hearRows(actions: BusinessActions): HearRow[] {
  // All in one business: the API looks at the notice's own.
  const can = (...needed: PermissionKey[]) =>
    Object.values(actions).some((list) => needed.every((action) => list.includes(action)));
  const rows: (HearRow | false)[] = [
    can("job.assign") && {
      icon: "briefcase",
      title: t("notifications.hear.taken"),
      line: t("notifications.hear.takenLine"),
    },
    can("job.view_all") && {
      icon: "check",
      title: t("notifications.hear.closed"),
      ...(can("job.view_all", "balance.view_all") && { line: t("notifications.hear.closedLine") }),
    },
    can("job.assign") && {
      icon: "undo",
      title: t("notifications.hear.back"),
      line: t("notifications.hear.backLine"),
    },
    can("job.accept") && {
      icon: "bell",
      title: t("notifications.hear.offer"),
      line: t("notifications.hear.offerLine"),
    },
    can("job.accept") && {
      icon: "calendar",
      title: t("notifications.hear.changed"),
      line: t("notifications.hear.changedLine"),
    },
  ];
  return rows.filter((row) => row !== false);
}
