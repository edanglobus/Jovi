// What "Who should take it?" shows (B377): the techs in words, who an offer asks, and each state.
// Spec: agent-os/specs/2026-12-23-1046-who-should-take-it
import {
  businessClock,
  DEFAULT_LOCALE,
  dateTimeFormat,
  type FreeTech,
  firstNameOf,
  formatTime,
  freeToOffer,
  isFreeTech,
  saidLength,
  soonestFirst,
  waitsForTech,
  whenFree,
} from "@jovi/shared";
import { personName, t } from "../../i18n";
import { lengthText, overlapDialog, timeSpan } from "../job-time";
import { timeText } from "../job-words";
import { offThroughText } from "../time-off";
import { failureText } from "./failure";
import type { WhoRead } from "./read";
import { isHeld, isUnderway } from "./routes";
import type { SendState } from "./send";

export interface TechRow {
  id: string;
  name: string;
  /** In place of the name: "I'll take it". */
  title?: string;
  /** "Free at 3:00 · 1 job today". */
  line: string;
  tone: "neutral" | "warning" | "good";
  assign: {
    label: string;
    /** Read aloud: "Assign to Carlos Mendez". */
    spoken: string;
    variant: "secondary" | "tertiary" | "soft";
    loading: boolean;
    disabled: boolean;
  } | null;
}

interface SheetButton {
  label: string;
  loading: boolean;
  disabled: boolean;
}

/** What only a job that a tech holds has (B786). */
export interface MoveView {
  /** The tech is on the way or there: a move asks first. */
  asks: boolean;
  takeBack: SheetButton;
  /** The question over the sheet. */
  ask: { title: string; body: string; keep: string; go: string } | null;
}

export interface ListView {
  kind: "list";
  title: string;
  note: string;
  subtitle: string;
  /** Null: the job waits for a tech. */
  move: MoveView | null;
  rows: TechRow[];
  offer: { label: string; techIds: string[]; loading: boolean; disabled: boolean } | null;
  /** In the offer button's place when nobody can get one. */
  noOffer: string | null;
  problem: { text: string; action: string | null } | null;
  overlap: ReturnType<typeof overlapDialog> | null;
}

/** Everything but the list: one line, and its button. */
export interface MessageView {
  kind: "loading" | "failed" | "offline" | "none" | "taken" | "closed" | "gone";
  text: string;
  action: string | null;
}

export interface ViewInput {
  read: { isPending: boolean; data: WhoRead | undefined; errorCode: string | null };
  send: SendState;
  selfId: string | null;
  now: Date;
  canOpen: boolean;
  /** Opened with Change: a job someone has is moved, not "taken". */
  isChange?: boolean;
  /** On the job's own page (B902): nothing closes. */
  isInPage?: boolean;
  /** The sheet in the new look (B1013): the rows of the job's page, and whose job it is in the title. */
  isNewLook?: boolean;
}

const HOUR = 60;
const MINUTE_MS = 60_000;
const NO_ANSWER = "service_unavailable";

const lostAccess = (code: string | null) => code === "permission_denied" || code === "not_found";

const message = (kind: MessageView["kind"], text: string, action: string | null): MessageView => ({
  kind,
  text,
  action,
});

/** "1 hr", "45 min", "1 hr 30 min". */
const shortLength = (minutes: number) =>
  minutes % HOUR === 0 ? t("whoTakesIt.hours", { hours: minutes / HOUR }) : lengthText(minutes);

const isToday = ({ free }: WhoRead, now: Date) => {
  const day = (at: Date) => businessClock(at, free.timeZone).day;
  return day(new Date(free.start)) === day(now);
};

/** "now", "3:00 PM", or "Dec 24, 3:00 PM" on another day. */
function whenText(data: WhoRead, now: Date): string {
  const { start, timeZone } = data.free;
  if (data.job.scheduledAt === null) return t("whoTakesIt.now");
  const time = formatTime(start, { locale: DEFAULT_LOCALE, timeZone });
  if (isToday(data, now)) return time;
  const day = dateTimeFormat(DEFAULT_LOCALE, { month: "short", day: "numeric", timeZone });
  return t("whoTakesIt.dayTime", { day: day.format(new Date(start)), time });
}

function subtitleOf(data: WhoRead, now: Date): string {
  const { free, job } = data;
  const customer = free.job.customerName;
  const words = {
    job: job.jobType.name,
    when: whenText(data, now),
  };
  const line = customer
    ? t("whoTakesIt.subtitleNamed", { ...words, customer })
    : t("whoTakesIt.subtitle", words);
  const said = saidLength(job.durationMinutes, job.jobType.durationMinutes);
  return said === null ? line : t("whoTakesIt.subtitleLength", { line, length: shortLength(said) });
}

function timeWords(tech: FreeTech, { free, job }: WhoRead, now: Date): string {
  if (tech.current) return t("whoTakesIt.hasJob");
  if (isFreeTech(tech)) {
    return job.scheduledAt === null
      ? t("whoTakesIt.freeNow")
      : t("whoTakesIt.freeAt", { time: timeText(free.start, free.timeZone) });
  }
  if (tech.offUntil) return offThroughText(tech.offUntil);
  if (tech.clashes.length === 0) return t("whoTakesIt.busyThen");
  const then = whenFree(tech, free.start, now);
  if (then && "time" in then) {
    return t("whoTakesIt.freeFrom", { time: timeText(then.time.toISOString(), free.timeZone) });
  }
  const starts = tech.clashes.map(({ start }) => Date.parse(start));
  const ends = tech.clashes.map(({ start, minutes }) => Date.parse(start) + minutes * MINUTE_MS);
  const [from, to] = [new Date(Math.min(...starts)), new Date(Math.max(...ends))];
  return t("whoTakesIt.busy", timeSpan(from, to, free.timeZone));
}

function jobsWords(count: number, today: boolean): string {
  if (count === 0) return t(today ? "whoTakesIt.noJobsToday" : "whoTakesIt.noJobsThatDay");
  return t(today ? "whoTakesIt.jobsToday" : "whoTakesIt.jobsThatDay", { count });
}

function lineOf(tech: FreeTech, data: WhoRead, send: SendState, now: Date): string {
  const { job, unavailableIds } = data;
  const parts = [
    timeWords(tech, data, now),
    isFreeTech(tech) && jobsWords(tech.jobsThatDay, isToday(data, now)),
    unavailableIds.includes(tech.id) && t("whoTakesIt.noOffers"),
    job.openOffers.some((offer) => offer.techId === tech.id) && t("whoTakesIt.hasOffer"),
    job.declinedTechIds.includes(tech.id) && t("whoTakesIt.declined"),
    send.refused.includes(tech.id) && t("whoTakesIt.refused"),
  ];
  return parts.filter(Boolean).join(", ");
}

const holderFirst = (techs: readonly FreeTech[], me: string | null) => [
  ...techs.filter((tech) => tech.current),
  ...soonestFirst(
    techs.filter((tech) => !tech.current),
    me,
  ),
];

/** The row's button; none for who has the job already. */
function assignOf(tech: FreeTech, isMove: boolean, { sending, isDone }: SendState) {
  if (tech.current) return null;
  const loading = sending !== null && "techId" in sending && sending.techId === tech.id;
  return {
    label: t(isMove ? "whoTakesIt.move" : "whoTakesIt.assign"),
    spoken: t(isMove ? "whoTakesIt.moveTo" : "whoTakesIt.assignTo", { name: tech.name }),
    variant: isFreeTech(tech) ? ("secondary" as const) : ("tertiary" as const),
    loading,
    disabled: isDone || (sending !== null && !loading),
  };
}

function rowsOf(data: WhoRead, send: SendState, now: Date, me: string | null): TechRow[] {
  const isMove = isHeld(data.job.status);
  return holderFirst(data.free.techs, me).map((tech) => ({
    id: tech.id,
    name: tech.name,
    // As in every list of who can go. Who has the job now keeps the name.
    ...(tech.id === me && !tech.current && { title: t("jobPage.me") }),
    line: lineOf(tech, data, send, now),
    tone: isFreeTech(tech) || tech.current ? "neutral" : "warning",
    assign: assignOf(tech, isMove, send),
  }));
}

/** Up to two by name: then the owner sees who gets it without reading the rows again. */
function offerLabel(names: string[]): string {
  const [first = "", second] = names;
  if (names.length === 1) return t("whoTakesIt.offerOne", { name: first });
  if (second && names.length === 2) return t("whoTakesIt.offerBoth", { first, second });
  return t("whoTakesIt.offerAll", { count: names.length });
}

function offerOf({ free, job, unavailableIds }: WhoRead, send: SendState, selfId: string | null) {
  const techIds = freeToOffer(free.techs, {
    callerId: selfId,
    declined: job.declinedTechIds,
    refused: send.refused,
    unavailable: unavailableIds,
  });
  if (techIds.length === 0) return null;
  const loading = send.sending?.kind === "offer";
  return {
    label: offerLabel(
      techIds.map((id) => {
        const name = free.techs.find((tech) => tech.id === id)?.name;
        return firstNameOf(name) || personName(name ?? null);
      }),
    ),
    techIds,
    loading,
    disabled: send.isDone || (send.sending !== null && !loading),
  };
}

/** Null while the job waits for a tech. */
function moveOf({ job }: WhoRead, send: SendState, selfId: string | null): MoveView | null {
  const { status } = job;
  if (!isHeld(status)) return null;
  const { asking, sending, isDone } = send;
  const loading = sending?.kind === "takeBack";
  const holder = job.techName ?? t("whoTakesIt.theTech");
  const asks = isUnderway(status);
  // Nobody gets a message about what they did themselves.
  const isTold = job.techId !== selfId;
  const keep = t("whoTakesIt.ask.keep", { holder });
  let ask: MoveView["ask"] = null;
  if (asking?.kind === "takeBack") {
    ask = {
      title: t("whoTakesIt.ask.takeBack", { holder }),
      body: isTold
        ? t("whoTakesIt.ask.takeBackBody", { holder })
        : t("whoTakesIt.ask.takeBackBodySelf"),
      keep,
      go: t("whoTakesIt.ask.takeBackGo"),
    };
  } else if (asking) {
    const { name } = asking.tech;
    ask = {
      title: t(status === "arrived" ? "whoTakesIt.ask.arrived" : "whoTakesIt.ask.onTheWay", {
        holder,
      }),
      body: isTold
        ? t("whoTakesIt.ask.moveBody", { holder, name })
        : t("whoTakesIt.ask.moveBodySelf", { name }),
      keep,
      go: t("whoTakesIt.moveTo", { name }),
    };
  }
  return {
    asks,
    takeBack: {
      label: t("whoTakesIt.takeBack"),
      loading,
      disabled: isDone || (sending !== null && !loading),
    },
    ask,
  };
}

function noteOf({ job, free }: WhoRead, selfId: string | null, isMove: boolean): string {
  if (!isMove) return t("whoTakesIt.note");
  if (free.techs.every(({ current }) => current)) return t("whoTakesIt.moveNoteNobody");
  return t(job.techId === selfId ? "whoTakesIt.moveNoteSelf" : "whoTakesIt.moveNote");
}

/** Until their next job that day, or null. */
const untilText = (tech: FreeTech | undefined, { free }: WhoRead) =>
  tech?.freeUntil ? timeText(tech.freeUntil, free.timeZone) : null;

/** "Free first, until 5:00 PM", or "Free first, no jobs today": the job's own time is in the title's line. */
function firstLine(line: string, until: string | null) {
  const [, jobs = "", ...rest] = line.split(", ");
  return [t("jobPage.firstFree"), until ? t("jobPage.until", { time: until }) : jobs, ...rest].join(
    ", ",
  );
}

/** Who can go first is on top and says so; the person themselves is "I'll take it". */
function pageRows(rows: TechRow[], data: WhoRead, selfId: string | null): TechRow[] {
  const free = data.free.techs.filter(isFreeTech);
  return rows.map((row, index) => {
    const isMe = row.id === selfId;
    const tech = free.find(({ id }) => id === row.id);
    const until = untilText(tech, data);
    const words = isMe
      ? { label: t("jobPage.take"), spoken: t("jobPage.takeIt") }
      : { label: t("jobPage.give"), spoken: t("jobPage.giveTo", { name: row.name }) };
    return {
      ...row,
      // Busy now is no alarm: the line says when they can go.
      tone: "neutral" as const,
      ...(isMe && { title: t("jobPage.me") }),
      ...(isMe && until && { line: t("jobPage.youFree", { time: until }) }),
      ...(index === 0 &&
        rows.length > 1 &&
        tech && {
          line: firstLine(row.line, until),
          tone: "good" as const,
        }),
      assign: row.assign && { ...row.assign, variant: "soft" as const, ...words },
    };
  });
}

/** The same rows, with the person's own last. */
const ownLast = (rows: TechRow[], selfId: string | null) => [
  ...rows.filter(({ id }) => id !== selfId),
  ...rows.filter(({ id }) => id === selfId),
];

/** The first rows, and the person's own among them when they can take it. */
export function shownRows(rows: TechRow[], most: number): TechRow[] {
  if (rows.length <= most + 1) return rows;
  const first = rows.slice(0, most);
  const own = rows.slice(most).filter(({ title }) => title);
  return [...first.slice(0, most - own.length), ...own];
}

/** "Who takes Nina Patel?", the work and the street under it, and what the two buttons do. */
function giveWords(data: WhoRead, offer: ListView["offer"], now: Date) {
  const { free, job } = data;
  const name = free.job.customerName;
  const street = job.customer?.address.split(",")[0];
  const only = offer?.techIds.length === 1 ? offer.techIds[0] : undefined;
  const asked = free.techs.find(({ id }) => id === only)?.name;
  const said = saidLength(job.durationMinutes, job.jobType.durationMinutes);
  return {
    title: name ? t("whoTakesIt.who", { name }) : t("whoTakesIt.whoJob"),
    subtitle: [
      job.jobType.name,
      street,
      whenText(data, now),
      said === null ? null : t("whoTakesIt.about", { length: shortLength(said) }),
    ]
      .filter(Boolean)
      .join(", "),
    note: asked
      ? t("whoTakesIt.giveNoteOne", { name: firstNameOf(asked) || asked })
      : t(offer ? "whoTakesIt.giveNote" : "whoTakesIt.giveOnly"),
  };
}

function overlapOf({ overlap }: SendState, selfId: string | null, isAlone: boolean) {
  if (!overlap) return null;
  const words = overlapDialog({
    techName: overlap.name,
    self: overlap.id === selfId,
    busyJobIds: [],
    calendar: undefined,
  });
  return isAlone ? { ...words, pickAnother: t("newJob.overlap.self.notNow") } : words;
}

function listView(data: WhoRead, input: ViewInput): ListView {
  const { send, selfId, now, isInPage, isNewLook } = input;
  const move = moveOf(data, send, selfId);
  const offer = move ? null : offerOf(data, send, selfId);
  const rows = rowsOf(data, send, now, selfId);
  const isGive = isNewLook && !move;
  const isAlone = isGive === true && data.free.techs.every(({ id }) => id === selfId);
  return {
    kind: "list",
    title: t(move ? "whoTakesIt.changeTitle" : "whoTakesIt.title"),
    note: noteOf(data, selfId, move !== null),
    move,
    subtitle: subtitleOf(data, now),
    rows: isInPage || isGive ? pageRows(isGive ? ownLast(rows, selfId) : rows, data, selfId) : rows,
    ...(isGive && giveWords(data, offer, now)),
    ...(isAlone && { note: "" }),
    offer,
    // Who works alone has nobody to offer it to, and only Take to press (B1017).
    noOffer: offer || move || isAlone ? null : t("whoTakesIt.noOffer"),
    problem: send.failed
      ? {
          text: failureText(send.failed),
          action: send.failed === NO_ANSWER ? t("whoTakesIt.tryAgain") : null,
        }
      : null,
    overlap: overlapOf(send, selfId, isAlone),
  };
}

/** Why there is no list to pick from, or null. */
function noList(data: WhoRead, failed: string | null, isChange: boolean): MessageView | null {
  const { status, techName } = data.job;
  const close = t("whoTakesIt.close");
  if (status === "done" || status === "canceled") {
    return message("closed", t("whoTakesIt.closed"), close);
  }
  // Opened with Change, a job someone has is what the sheet is for.
  if (isChange && isHeld(status)) return null;
  // The API said it is taken: the list goes at once, the name comes with the next read.
  if (!waitsForTech(status) || failed === "job_not_open") {
    const text = techName ? t("whoTakesIt.taken", { name: techName }) : t("whoTakesIt.takenNoName");
    return message("taken", text, close);
  }
  return data.free.techs.length === 0 ? message("none", t("whoTakesIt.none"), null) : null;
}

export function whoTakesItView(input: ViewInput): ListView | MessageView {
  const { read, send, canOpen, isChange = false, isInPage = false } = input;
  // On the page the list says what went wrong, and the read that follows says how the job is now.
  const failed = isInPage ? null : send.failed;
  const close = t("whoTakesIt.close");
  if (!canOpen || lostAccess(read.errorCode) || lostAccess(failed)) {
    return message("gone", t("whoTakesIt.gone"), close);
  }
  const { data } = read;
  if (!data) {
    if (read.isPending) return message("loading", t("whoTakesIt.loading"), null);
    const again = t("whoTakesIt.tryAgain");
    return read.errorCode === NO_ANSWER
      ? message("offline", t("whoTakesIt.offline"), again)
      : message("failed", t("whoTakesIt.failed"), again);
  }
  return noList(data, failed, isChange) ?? listView(data, input);
}
