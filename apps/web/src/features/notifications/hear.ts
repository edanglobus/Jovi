// "You hear from us when" in the panel with nothing in it (B331): only what the API really sends this person.
// The phone has the same rule and words (apps/mobile): change both.
import type { BusinessActions, PermissionKey } from "@jovi/shared";
import { t } from "../../i18n";

export interface HearRow {
  title: string;
  line?: string;
}

/** What a business sends to who sees every job, then to who takes jobs. An owner may do both. Neither: nothing. */
export function hearRows(actions: BusinessActions): HearRow[] {
  const can = (action: PermissionKey) =>
    Object.values(actions).some((list) => list.includes(action));
  const owner: HearRow[] = [
    { title: t("notifications.hear.taken"), line: t("notifications.hear.takenLine") },
    {
      title: t("notifications.hear.closed"),
      ...(can("balance.view_all") && { line: t("notifications.hear.closedLine") }),
    },
    { title: t("notifications.hear.back"), line: t("notifications.hear.backLine") },
  ];
  const tech: HearRow[] = [
    { title: t("notifications.hear.offer"), line: t("notifications.hear.offerLine") },
    { title: t("notifications.hear.changed"), line: t("notifications.hear.changedLine") },
  ];
  return [...(can("job.view_all") ? owner : []), ...(can("job.accept") ? tech : [])];
}
