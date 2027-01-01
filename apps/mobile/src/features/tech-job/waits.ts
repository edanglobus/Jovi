// What waits on this phone in the new look (B958, design/v4/servlex-look), in words: each saved close, step and photo
// with whose job it is, and why the API refused one. The queue is ./close-outbox.ts.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look
import type { JobWork, MySchedule } from "@jovi/shared";
import { statusWord } from "@jovi/shared";
import { t } from "../../i18n";
import { commas, moneyText, timeText } from "../job-words";
import { type SavedAction, type SavedPhoto, savedMoney } from "./close-outbox";
import { reasonText } from "./not-sent";

/** What Today knows of the jobs; a job it doesn't know is "A job". */
export interface WaitsOf {
  works?: ReadonlyMap<string, JobWork | null> | undefined;
  jobs?: Pick<MySchedule, "jobs" | "businesses"> | undefined;
  userId: string | null;
  /** The phone's, for a business the schedule doesn't have. */
  timeZone: string;
}

export interface WaitRow {
  id: string;
  title: string;
  line: string;
  /** Why the API said no; null while it only waits. */
  refused: { reason: string } | null;
  /** The saved ones behind the row: photos of one job stand together. */
  actions: SavedAction[];
}

const jobOf = ({ jobId }: SavedAction, { jobs }: WaitsOf) =>
  jobs?.jobs.find(({ id }) => id === jobId);

function placeOf(action: SavedAction, of: WaitsOf): string | null {
  const address = jobOf(action, of)?.address;
  return address ? (address.split(",")[0] ?? address) : null;
}

function jobText(action: SavedAction, of: WaitsOf): string {
  const name = of.works?.get(action.jobId)?.customer?.name;
  return name ? t("waits.jobOf", { name }) : (placeOf(action, of) ?? t("waits.someJob"));
}

function savedTime({ businessId, savedAt }: SavedAction, { jobs, timeZone }: WaitsOf): string {
  const zone = jobs?.businesses.find(({ id }) => id === businessId)?.timeZone ?? timeZone;
  return timeText(new Date(savedAt).toISOString(), zone);
}

function wordsOf(action: Exclude<SavedAction, SavedPhoto>, of: WaitsOf) {
  const job = jobText(action, of);
  const time = savedTime(action, of);
  if (action.kind === "move") {
    const status = t(`status.${statusWord(action.body.status)}`).toLowerCase();
    return { title: t("waits.moved", { job, status }), line: time };
  }
  const { body } = action;
  if (body.result === "customer_canceled")
    return { title: t("waits.canceled", { job }), line: time };
  const money = savedMoney(body);
  const paid = money
    ? t("close.savedMoneyShort", {
        method: t(`close.method.${money.method}`),
        amount: moneyText(money.amountCents),
      })
    : t("close.notPaid");
  return { title: t("waits.closed", { job }), line: commas([paid, time]) };
}

/** What happened first is first. The refused ones are last, as a person has to look at them. */
export function waitRows(items: readonly SavedAction[], of: WaitsOf): WaitRow[] {
  const groups = new Map<string, SavedAction[]>();
  for (const action of items) {
    const id =
      action.kind === "photo"
        ? `photos.${action.jobId}.${action.notSent?.code ?? "waits"}`
        : action.key;
    groups.set(id, [...(groups.get(id) ?? []), action]);
  }
  const rows = [...groups].flatMap(([id, actions]): WaitRow[] => {
    const [first] = actions;
    if (!first) return [];
    const reason = first.notSent ? reasonText(first, of.userId) : null;
    const words =
      first.kind === "photo"
        ? {
            title: t("waits.photos", { count: actions.length }),
            line: t("waits.from", { place: jobText(first, of) }),
          }
        : wordsOf(first, of);
    return [{ id, ...words, refused: reason === null ? null : { reason }, actions }];
  });
  return [...rows.filter(({ refused }) => !refused), ...rows.filter(({ refused }) => refused)];
}
