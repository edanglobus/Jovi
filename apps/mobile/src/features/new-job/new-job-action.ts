// The "+" beside the tab bar: opens New job, only for people who may create jobs (the API checks
// again).
import type { BusinessActions } from "@jovi/shared";
import { t } from "../../i18n";
import { jobBusinessId } from "./business";

type Router = { navigate: (href: "/new-job") => void };

export function newJobAction(businesses: BusinessActions | undefined, router: Router) {
  if (!businesses || jobBusinessId(businesses) === null) return null;
  return {
    label: t("newJob.open"),
    icon: "plus",
    // Not `push`: a second quick tap would open a second sheet.
    onPress: () => router.navigate("/new-job"),
  } as const;
}
