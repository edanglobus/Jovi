// The get started card (B330) in words, what each step opens and when it is read again. The API
// decides the steps and whether the card shows.
// Spec: agent-os/specs/2026-12-22-2301-get-started-card
import {
  type BusinessActions,
  type GetStarted,
  type GetStartedStepKey,
  getStartedNext,
  type PermissionKey,
  showsMinutes,
} from "@jovi/shared";
import type { IconName } from "@jovi/ui/web";
import { t } from "../../i18n";
import { SETUP_INVITE_PATH, SETUP_JOB_TYPES_PATH } from "../setup";
import { viewAllBusiness } from "../ui";
import { canCreateHere, lostAccess } from "./dashboard";

/** Steps change a few times in all, so not the board's 4 s. A job change reads it sooner. */
export const GET_STARTED_REFRESH_MS = 60_000;

/** Under `["dashboard"]`: a job change and a created job read it again with the board. */
export const getStartedKey = (businessId: string | null) =>
  ["dashboard", "get-started", businessId] as const;

/** Display only: the API checks `business.manage` on every call. */
export const mayGetStarted = (businesses: BusinessActions, businessId: string | null): boolean =>
  businessId !== null && (businesses[businessId]?.includes("business.manage") ?? false);

/** A hidden or finished card never comes back, and a refused read stays refused, during a visit. */
export const isOver = (data: GetStarted | undefined, errorCode: string | null): boolean =>
  data?.show === false || lostAccess(errorCode);

/** What a step opens: a page, the shell's New job drawer, or nothing for this person or page. */
export type StepOpens = { href: string } | "new_job" | null;

/** Never a page that shows another business. */
export function stepOpens(
  key: GetStartedStepKey,
  businessId: string,
  businesses: BusinessActions,
): StepOpens {
  const may = (action: PermissionKey) => businesses[businessId]?.includes(action) ?? false;
  const search = `?businessId=${businessId}`;
  switch (key) {
    case "job_types_and_split":
      return may("business.manage") ? { href: `${SETUP_JOB_TYPES_PATH}${search}` } : null;
    case "invite_tech":
      return may("team.manage") ? { href: `${SETUP_INVITE_PATH}${search}` } : null;
    case "create_job":
      return canCreateHere(businesses, businessId) ? "new_job" : null;
    case "close_job":
      return viewAllBusiness(businesses) === businessId ? { href: "/jobs" } : null;
    case "settle_up":
      return viewAllBusiness(businesses, "balance.view_all") === businessId
        ? { href: "/money" }
        : null;
  }
}

const ICONS: Record<GetStartedStepKey, IconName> = {
  job_types_and_split: "list",
  invite_tech: "users",
  create_job: "plus",
  close_job: "circle-check",
  settle_up: "wallet",
};

export interface StepText {
  key: GetStartedStepKey;
  icon: IconName;
  /** "Done" or "Step 3". */
  mark: string;
  title: string;
  line: string;
  done: boolean;
  /** The one step with the Start button. */
  next: boolean;
}

/** The card's words, in the API's order. */
export function getStartedText(
  { steps, doneCount }: GetStarted,
  canOpen: (key: GetStartedStepKey) => boolean,
): { line: string; steps: StepText[] } {
  const next = getStartedNext(steps, canOpen);
  return {
    line: t(
      showsMinutes(steps) ? "dashboard.getStarted.lineMinutes" : "dashboard.getStarted.line",
      { done: doneCount, total: steps.length },
    ),
    steps: steps.map(({ key, done }, index) => ({
      key,
      icon: ICONS[key],
      mark: done
        ? t("dashboard.getStarted.done")
        : t("dashboard.getStarted.step", { number: index + 1 }),
      title: t(`dashboard.getStarted.title.${key}`),
      line: t(`dashboard.getStarted.about.${key}`),
      done,
      next: key === next,
    })),
  };
}
