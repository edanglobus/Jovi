// The "+" beside the tab bar: New job for people who may create jobs, Add a job for people who only work
// for a business (B436). The API checks again.
import { type BusinessActions, worksForBusiness } from "@jovi/shared";
import { t } from "../../i18n";
import { jobBusinessId } from "./business";

type Router = { navigate: (href: "/new-job" | "/add-job") => void };

export function newJobAction(businesses: BusinessActions | undefined, router: Router) {
  if (!businesses) return null;
  const creates = jobBusinessId(businesses) !== null;
  if (!creates && !addsJobs(businesses)) return null;
  return {
    /** False: only Add a job, for a business they work for. */
    creates,
    label: t(creates ? "newJob.open" : "addJob.title"),
    icon: "plus",
    // Not `push`: a second quick tap would open a second sheet.
    onPress: () => router.navigate(creates ? "/new-job" : "/add-job"),
  } as const;
}

/** Does the person add jobs for any business they work for? */
export const addsJobs = (businesses: BusinessActions): boolean =>
  Object.keys(businesses).some((id) => worksForBusiness(businesses, id));
