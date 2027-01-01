// What the estimate page says in the new look (B936, design/v4/servlex-look 32, "Estimate, sent"), without React.
import {
  type Estimate,
  type EstimateDecision,
  estimateLimits,
  estimateNumberText,
  firstNameOf,
} from "@jovi/shared";
import type { HistoryEvent, LineStep } from "@jovi/ui";
import { t } from "../../i18n";
import { centsText, forLine, shortDay } from "../priced";
import type { EstimatePageView } from "./estimate-flow";
import type { EstimateJob } from "./estimate-read";

const numbered = (estimate: Estimate) =>
  t("estimates.numbered", { number: estimateNumberText(estimate) });

/** A draft is named by its number, a sent one by who it is for. */
export function headOf({ shown, isEditing }: EstimatePageView, job: EstimateJob) {
  const name = job.customerName;
  if (isEditing || !shown) {
    return {
      title: shown ? numbered(shown) : t("estimates.new"),
      line: forLine(name, job.address, shown?.version ?? 1),
    };
  }
  const version = shown.version > 1 ? t("priced.versionShort", { version: shown.version }) : null;
  const rest = [name ? numbered(shown) : null, version, job.typeName].filter(Boolean).join(", ");
  return { title: name ?? numbered(shown), line: rest };
}

const ANSWERS = {
  approved: { label: "estimates.look.saidYes", color: "done" },
  declined: { label: "estimates.look.saidNo", color: "late" },
  expired: { label: "estimates.look.ranOut", color: "late" },
} as const;
const answerOf = ({ status }: Estimate) =>
  status in ANSWERS ? ANSWERS[status as keyof typeof ANSWERS] : null;

/** Sent, then what they said. Null: nobody answered yet (`waitsFor`). */
export function stepsOf(estimate: Estimate, timeZone: string) {
  const { sentAt, decidedAt, validUntil } = estimate;
  const answer = answerOf(estimate);
  if (!answer) return null;
  const dayOf = (at: string | null) => (at ? shortDay(at, timeZone) : undefined);
  const steps: LineStep[] = [
    { label: t(answer.label), color: answer.color, time: dayOf(decidedAt ?? validUntil) },
  ];
  if (sentAt) {
    steps.unshift({ label: t("priced.happened.sent"), color: "accepted", time: dayOf(sentAt) });
  }
  const label = steps.map((step) => [step.label, step.time].filter(Boolean).join(" ")).join(", ");
  return { label, steps, passed: steps.length };
}

/** A sent one nobody answered: what the page waits for. */
export function waitsFor(estimate: Estimate, name: string | null, timeZone: string) {
  if (estimate.status !== "sent") return null;
  const { sentAt, validUntil } = estimate;
  const first = firstNameOf(name);
  const title = first
    ? t("estimates.look.waitsForName", { name: first })
    : t("estimates.look.waitsForThem");
  const until = validUntil ? shortDay(validUntil, timeZone) : null;
  if (!sentAt)
    return { title, line: until ? t("estimates.look.goodUntil", { day: until }) : undefined };
  const day = shortDay(sentAt, timeZone);
  return {
    title,
    line: until
      ? t("estimates.look.sentGood", { day, until })
      : t("estimates.look.sentOn", { day }),
  };
}

/** What happened, the newest first. */
export function happened(estimate: Estimate, timeZone: string): HistoryEvent[] {
  const { sentAt, decidedAt, decidedHow } = estimate;
  const events: HistoryEvent[] = [];
  const answer = answerOf(estimate);
  if (decidedAt && answer) {
    const what = t(answer.label);
    events.push({
      key: "answer",
      title: decidedHow
        ? t("estimates.look.saidHow", { what, how: t(`estimates.how.${decidedHow}`) })
        : what,
      time: shortDay(decidedAt, timeZone),
      color: answer.color,
    });
  }
  if (sentAt) {
    events.push({
      key: "sent",
      title: t("priced.happened.sent"),
      time: shortDay(sentAt, timeZone),
      color: "accepted",
    });
  }
  return events;
}

/** "Sarah said yes". */
export function saidText(decision: EstimateDecision, name: string | null): string {
  const first = firstNameOf(name);
  if (!first)
    return t(decision === "approved" ? "estimates.look.theySaidYes" : "estimates.look.theySaidNo");
  const key = decision === "approved" ? "estimates.look.nameSaidYes" : "estimates.look.nameSaidNo";
  return t(key, { name: first });
}

/** Over the ways to answer: "Sarah said yes to $469.81. How did they tell you?". */
export const askText = (decision: EstimateDecision, estimate: Estimate, name: string | null) =>
  t("estimates.look.yesAsk", {
    who: saidText(decision, name),
    amount: centsText(estimate.totalCents),
  });

const DAY = 24 * 60 * 60 * 1000;
/** The day a draft would run out if it goes today. Undefined: the days can't be read. */
export function goodUntil(validDays: string, now: Date, timeZone: string): string | undefined {
  const typed = validDays.trim();
  const days = /^\d+$/.test(typed) ? Number(typed) : 0;
  if (days < estimateLimits.minValidDays || days > estimateLimits.maxValidDays) return undefined;
  const last = new Date(now.getTime() + days * DAY).toISOString();
  return t("estimates.look.goodUntil", { day: shortDay(last, timeZone) });
}
