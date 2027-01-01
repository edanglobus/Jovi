// Who can take it in the job panel (B374, before: Choose a tech, B255): when it shows, each tech in
// words, who gets the offer, and the Tech busy buttons. The busy words and error reasons are the
// calendar's, shared from features/ui (B263). Plain, tested in node.
// Spec: agent-os/specs/2026-12-18-1932-web-job-drawer-extras
import {
  activeJobStatuses,
  businessClock,
  type FreeTech,
  type FreeTechs,
  freeToOffer,
  isFreeTech,
  type JobStatus,
  soonestFirst,
  waitsForTech,
} from "@jovi/shared";
import { t } from "../../i18n";
import {
  assignErrorReason,
  offThroughText,
  busyText as sharedBusy,
  mainButton as sharedButton,
  timeText,
} from "../ui";

export {
  assignErrorReason,
  failureView,
  isNetworkFailure,
  rangeText,
  type TechRow,
  techRows,
} from "../ui";

/** Only a job not taken yet (new, offered), and only with `job.assign` (display only). */
export const chooseTechShown = (status: JobStatus, canAssign: boolean): boolean =>
  canAssign && waitsForTech(status);

/** A tech holds it: the panel names them, with Change for who may assign (B789; display only). */
export const isHeld = (status: JobStatus): boolean =>
  (activeJobStatuses as readonly JobStatus[]).includes(status);

/** On the way or there: taking the job away is asked first. */
export const isUnderway = (status: JobStatus): boolean =>
  status === "on_the_way" || status === "arrived";

/** Who has the job, for who may move it (B789). */
export type Holder = { status: JobStatus; techId: string | null };

/** Right before a move, from what the person saw when they picked: "ask", the tech went on since then, so they
 * say yes to that too; "changed", the tech lost the job. As on the phone. */
export function moveCheck(seen: Holder, now: Holder): "go" | "ask" | "changed" {
  if (!isHeld(now.status) || now.techId !== seen.techId) return "changed";
  return now.status !== seen.status && isUnderway(now.status) ? "ask" : "go";
}

/** The API's word for a job that is not as the page shows it. */
export const JOB_CHANGED = "illegal_status_change";

/** For display only, the API decides. */
export const mayMove = (actions: readonly string[]): boolean =>
  actions.includes("job.assign") && actions.includes("job.view_all");

/** Null: no tech holds it, or the person may not move it. As on the phone: a tech who only sees their own jobs
 * may not, even with `job.assign` (display only). */
export const holderOf = (job: Holder | null, actions: readonly string[]): Holder | null =>
  job && isHeld(job.status) && mayMove(actions) ? { status: job.status, techId: job.techId } : null;

/** "Pick a tech" (off) until a tech is picked, then "Assign to Dani". */
export const mainButton = (pickedName: string | null): { label: string; disabled: boolean } =>
  sharedButton("assign", pickedName);

/** An assign that failed after its list closed: names the job, never the tech (B443). */
export const lateFailure = (
  job: string,
  code: string | null,
  isMove = false,
): { title: string; reason: string } => ({
  title: t(isMove ? "jobs.tech.lateFailed" : "jobs.assign.lateFailed", { job }),
  reason: code === "tech_busy" ? t("jobs.assign.lateBusy") : assignErrorReason(code),
});

/** The Tech busy check's buttons: pick another first, then assign anyway. */
export const busyButtons = (): { main: string; anyway: string } => ({
  main: t("calendar.assign.pickAnother"),
  anyway: t("jobs.assign.anyway"),
});

/** The Tech busy check's title and body: who, and by how much they overlap (time only). */
export function busyText(tech: FreeTech, free: FreeTechs): { title: string; body: string } {
  const { title, body } = sharedBusy({
    tech,
    techs: free.techs,
    job: free,
    timeZone: free.timeZone,
    jobs: [],
  });
  return { title, body };
}

const MINUTE_MS = 60_000;

export interface PanelTech {
  id: string;
  name: string;
  /** "Free until 5:15 PM · 2 jobs today". */
  line: string;
  /** Already holds the job: nothing to assign. */
  current: boolean;
  isFree: boolean;
}

type PanelInput = {
  free: Pick<FreeTechs, "techs" | "timeZone" | "start">;
  now: Date;
  /** The signed-in person: after whoever can go just as soon. */
  me?: string | null;
  /** Techs who hold an open offer. */
  offered: readonly string[];
  /** Techs who declined this job. */
  declined: readonly string[];
  /** Techs the last send was refused for. */
  refused: readonly string[];
};

/** "Free until 5:15 PM", "Free from 4:15 PM" (the end of their last clash), "Has this job now". */
function timeWords(tech: FreeTech, timeZone: string): string {
  const time = (at: Date) => timeText(at, timeZone);
  if (tech.current) return t("calendar.assign.hasJob");
  if (isFreeTech(tech)) {
    return tech.freeUntil
      ? t("calendar.assign.freeUntil", { time: time(new Date(tech.freeUntil)) })
      : t("calendar.assign.free");
  }
  if (tech.offUntil) return offThroughText(tech.offUntil);
  const ends = tech.clashes.map(({ start, minutes }) => Date.parse(start) + minutes * MINUTE_MS);
  return ends.length > 0
    ? t("day.tech.freeFrom", { time: time(new Date(Math.max(...ends))) })
    : t("jobs.who.busy");
}

function jobsWords(count: number, today: boolean): string {
  if (count === 0) return t(today ? "jobs.who.noJobsToday" : "jobs.who.noJobsThatDay");
  return t(today ? "jobs.who.jobsToday" : "jobs.who.jobsThatDay", { count });
}

/** Every tech, who can go first on top. */
export function panelTechs({ free, now, ...marks }: PanelInput): PanelTech[] {
  const { techs, timeZone, start } = free;
  const day = (at: Date) => businessClock(at, timeZone).day;
  const today = day(new Date(start)) === day(now);
  return soonestFirst(techs, marks.me ?? null).map((tech) => ({
    id: tech.id,
    name: tech.name,
    current: tech.current,
    isFree: isFreeTech(tech),
    line: [
      timeWords(tech, timeZone),
      jobsWords(tech.jobsThatDay, today),
      marks.offered.includes(tech.id) ? t("jobs.who.hasOffer") : null,
      marks.declined.includes(tech.id) ? t("jobs.who.declined") : null,
      marks.refused.includes(tech.id) ? t("jobs.who.refused") : null,
    ]
      .filter((part) => part !== null)
      .join(" · "),
  }));
}

/** Who "Send to 2 free techs" asks: free, and not the caller, declined or refused in this send. */
export const freeToSend = (
  techs: readonly FreeTech[],
  not: { callerId: string | null; declined: readonly string[]; refused: readonly string[] },
): string[] => freeToOffer(techs, not);

/** The Tech busy check's second button: "Assign to Mike anyway" or "Move to Mike anyway". */
export const anywayLabel = (kind: "assign" | "move", name: string): string =>
  t(kind === "assign" ? "calendar.assign.assignAnyway" : "calendar.assign.moveAnyway", { name });
