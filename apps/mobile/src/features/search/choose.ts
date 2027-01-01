// Choosing several jobs of the list (B943, design/v4/servlex-look, picture 07): what can be done with them, and why
// not, without React. Display only: the API decides.
import type { BusinessActions, JobsTableRow } from "@jovi/shared";
import { firstNameOf } from "@jovi/shared";
import { t } from "../../i18n";
import { canOpenWhoTakesIt, isUnderway } from "../who-takes-it";
import { noFilters, pressChip, type TabFilters } from "./jobs-tab";

const canCancel = (businessId: string, businesses: BusinessActions) =>
  (businesses[businessId] ?? []).includes("job.cancel");
const canMove = (businessId: string, businesses: BusinessActions) =>
  (businesses[businessId] ?? []).includes("job.create");

/** Whether Jobs has "Choose": who sees every job and may give or cancel one. */
export const canChoose = (businessId: string, businesses: BusinessActions): boolean =>
  (businesses[businessId] ?? []).includes("job.view_all") &&
  (canOpenWhoTakesIt(businessId, businesses) || canCancel(businessId, businesses));

/** Only what is still to do can be given, moved or canceled. */
export const openJobs = (): TabFilters => pressChip("to_do", noFilters());

export interface ChosenJob {
  id: string;
  /** The customer, or the job type when there is no name. */
  title: string;
  hasName: boolean;
  status: JobsTableRow["status"];
}

export const chosenJob = ({ id, customerName, jobType, status }: JobsTableRow): ChosenJob => ({
  id,
  title: customerName ?? jobType.name,
  hasName: customerName !== null,
  status,
});

export function chooseView(
  jobs: readonly ChosenJob[],
  all: number,
  businessId: string,
  businesses: BusinessActions,
) {
  const count = jobs.length;
  const started = jobs.find(({ status }) => isUnderway(status));
  // One line, for the first thing that stops a button.
  let why: string | null = null;
  if (count === 0) why = t("search.choose.none");
  else if (started) {
    why = started.hasName
      ? t("search.choose.started", { name: firstNameOf(started.title) || started.title })
      : t("search.choose.startedType", { type: started.title });
  }
  return {
    title: count === 0 ? t("search.choose.title") : t("search.choose.count", { count }),
    all: t(count === all && all > 0 ? "search.choose.clear" : "search.choose.all"),
    isAll: count === all && all > 0,
    why,
    give: canOpenWhoTakesIt(businessId, businesses)
      ? {
          label: count === 0 ? t("search.choose.giveNone") : t("search.choose.give", { count }),
          disabled: count === 0 || started !== undefined,
        }
      : null,
    /** Another time is for one job: two jobs at one time is not what anyone wants. */
    time: canMove(businessId, businesses) ? { disabled: count !== 1 } : null,
    cancel: canCancel(businessId, businesses)
      ? { label: t("search.choose.cancel", { count }), disabled: count === 0 }
      : null,
  };
}
