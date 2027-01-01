// One tech for several chosen jobs (B943, design/v4/servlex-look, pictures 07 and 08): who is free for all of them,
// the words of the sheet, and the calls. Each job is its own call, so each has its own answer and message.
import {
  type ApiClient,
  assignJob,
  businessClock,
  type FreeTech,
  type FreeTechs,
  firstNameOf,
  getFreeTechs,
  isFreeTech,
  type JobStatus,
  takeBackJob,
  valueOrThrow,
} from "@jovi/shared";
import { t } from "../../i18n";
import { timeText } from "../job-words";
import { isHeld } from "./routes";

/** At a time, so many jobs do not hold back the rest of the app. */
const TOGETHER = 5;

export interface GivenJob {
  id: string;
  title: string;
  status: JobStatus;
}

export interface ManyRow {
  id: string;
  name: string;
  line?: string;
  /** A yes is a yes to their other job too. */
  isBusy: boolean;
}

export async function readFreeForAll(
  call: ApiClient["call"],
  businessId: string,
  jobs: readonly GivenJob[],
): Promise<FreeTechs[]> {
  const read: FreeTechs[] = [];
  for (let from = 0; from < jobs.length; from += TOGETHER) {
    const some = jobs.slice(from, from + TOGETHER);
    const answers = await Promise.all(
      some.map(({ id }) => call(getFreeTechs, { params: { jobId: id }, query: { businessId } })),
    );
    read.push(...answers.map(valueOrThrow));
  }
  return read;
}

/** The job is theirs already, so its time is free for it. */
const isFreeFor = (tech: FreeTech) => tech.current || isFreeTech(tech);

const dayOf = ({ start, timeZone }: FreeTechs) => businessClock(new Date(start), timeZone).day;

/** When their last job before these ends, or how many they have; nothing for jobs on more than one day. */
function freeLine(ofTech: readonly FreeTech[], reads: readonly FreeTechs[], now: Date) {
  const [first] = reads;
  const [tech] = ofTech;
  if (!first || !tech || new Set(reads.map(dayOf)).size > 1) return undefined;
  if (tech.freeFrom) {
    return t("whoTakesIt.freeFrom", { time: timeText(tech.freeFrom, first.timeZone) });
  }
  if (tech.jobsThatDay > 0) return undefined;
  const isToday = dayOf(first) === businessClock(now, first.timeZone).day;
  return t(isToday ? "whoTakesIt.many.noJobsToday" : "whoTakesIt.many.noJobsThatDay");
}

/** "At another job at 2:15 PM": the first of these jobs they can't be at. */
function busyLine(ofTech: readonly FreeTech[], reads: readonly FreeTechs[]) {
  const at = ofTech.findIndex((tech) => !isFreeFor(tech));
  const read = reads[at];
  return ofTech[at]?.offUntil || !read
    ? t("whoTakesIt.many.off")
    : t("whoTakesIt.many.busyAt", { time: timeText(read.start, read.timeZone) });
}

/** The techs who can take every job, then those who have another one at the time of some. The person is last. */
export function manyRows(reads: readonly FreeTechs[], me: string | null, now: Date) {
  const inOrder = [...reads].sort((a, b) => a.start.localeCompare(b.start));
  const people = inOrder[0]?.techs ?? [];
  const rows = people.flatMap((person): ManyRow[] => {
    const ofTech = inOrder.flatMap(({ techs }) => techs.filter(({ id }) => id === person.id));
    // Left the team between two answers.
    if (ofTech.length !== inOrder.length) return [];
    const isBusy = !ofTech.every(isFreeFor);
    const line = isBusy ? busyLine(ofTech, inOrder) : freeLine(ofTech, inOrder, now);
    return [
      {
        id: person.id,
        name: person.id === me ? t("whoTakesIt.many.you") : person.name,
        isBusy,
        ...(line !== undefined && { line }),
      },
    ];
  });
  const mineLast = [...rows.filter(({ id }) => id !== me), ...rows.filter(({ id }) => id === me)];
  return {
    free: mineLast.filter(({ isBusy }) => !isBusy),
    busy: mineLast.filter(({ isBusy }) => isBusy),
  };
}

/** "Nina Patel at 2:15 PM and Eva Lind at 4:00 PM"; the third and on are a number. */
export function jobsLine(jobs: readonly GivenJob[], reads: readonly FreeTechs[] | undefined) {
  const names = jobs.slice(0, 2).map(({ id, title }) => {
    const read = reads?.find(({ jobId }) => jobId === id);
    return read
      ? t("whoTakesIt.many.at", { name: title, time: timeText(read.start, read.timeZone) })
      : title;
  });
  const rest = jobs.length - names.length;
  if (rest > 0) return t("whoTakesIt.many.andMore", { names: names.join(", "), count: rest });
  const [first = "", second] = names;
  return second ? t("whoTakesIt.many.and", { first, second }) : first;
}

export const manyTitle = (count: number) =>
  count === 1 ? t("whoTakesIt.title") : t("whoTakesIt.many.title", { count });

export function freeTitle(count: number) {
  if (count === 1) return t("whoTakesIt.many.free");
  return count === 2 ? t("whoTakesIt.many.freeBoth") : t("whoTakesIt.many.freeAll", { count });
}

/** "Give both to Chris". */
export function giveLabel(count: number, row: ManyRow | undefined, me: string | null): string {
  if (!row) return t("whoTakesIt.many.pick");
  if (row.id === me) {
    if (count === 1) return t("whoTakesIt.many.takeOne");
    return count === 2 ? t("whoTakesIt.many.takeBoth") : t("whoTakesIt.many.takeAll", { count });
  }
  const name = firstNameOf(row.name) || row.name;
  if (count === 1) return t("whoTakesIt.many.giveOne", { name });
  return count === 2
    ? t("whoTakesIt.many.giveBoth", { name })
    : t("whoTakesIt.many.giveAll", { name, count });
}

/** Under the list, once it is done. */
export function givenText(count: number, row: ManyRow, me: string | null): string {
  return row.id === me
    ? t("whoTakesIt.many.taken", { count })
    : t("whoTakesIt.many.given", { count, name: firstNameOf(row.name) || row.name });
}

/** Gives each job to this tech; the answer is those that didn't go. */
export async function giveAll(
  call: ApiClient["call"],
  businessId: string,
  jobs: readonly GivenJob[],
  to: ManyRow,
): Promise<GivenJob[]> {
  const failed: GivenJob[] = [];
  const body = { businessId, techId: to.id, allowOverlap: to.isBusy };
  for (let from = 0; from < jobs.length; from += TOGETHER) {
    const some = jobs.slice(from, from + TOGETHER);
    const answers = await Promise.all(
      some.map(({ id, status }) =>
        call(isHeld(status) ? takeBackJob : assignJob, { params: { jobId: id }, body }),
      ),
    );
    failed.push(...some.filter((_, at) => answers[at]?.ok !== true));
  }
  return failed;
}
