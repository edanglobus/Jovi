// Fix the amount of a closed job (the 18 design changes, 6): the words of the page, what Save waits for
// and one send. The API splits the new price; nothing here works out a share.
// Spec: agent-os/specs/2026-12-27-0140-eighteen-design-changes
import {
  type ApiClient,
  actionKeys,
  type Cents,
  type CorrectionPreview,
  centsAsTyped,
  cleanLines,
  codeOf,
  correctJobAmount,
  formatMoney,
  isGoneCode,
  typedCents,
  valueOrThrow,
} from "@jovi/shared";
import type { MoneyLine } from "@jovi/ui";
import { t } from "../../i18n";
import { shareLabel } from "./past-job-money";

const money = (cents: number) => formatMoney(cents as Cents);

/** In one line, and as two amounts for the look that strikes the old one through. */
function changed(from: number, to: number) {
  const both = { before: money(from), after: money(to) };
  const change = { ...both, read: t("pastJob.fix.changeRead", both) };
  return { amount: t("pastJob.fix.change", both), change };
}

/** The new price in cents; null while it is empty or the one the job closed at. */
export function newCents(text: string, preview: CorrectionPreview): number | null {
  const cents = text === "" ? null : typedCents(text);
  return cents === preview.now.amountCents ? null : cents;
}

/** False when an owner did the job (B641): nothing goes between them and the business. */
const hasTechShare = ({ techPercent, paidTo, now }: CorrectionPreview) =>
  techPercent !== 0 || now.techShareCents !== 0 || paidTo === "tech";

/** Before and after for each side; null until the API answered for this very price. */
export function splitLines(
  preview: CorrectionPreview,
  cents: number,
  techName: string | null,
): MoneyLine[] | null {
  const { now, after, techPercent: percent } = preview;
  if (after?.amountCents !== cents) return null;
  const [taxNow, taxAfter] = [now.taxCents ?? 0, after.taxCents ?? 0];
  const share = shareLabel(techName, percent);
  return [
    ...(taxNow === 0 && taxAfter === 0
      ? []
      : [
          {
            key: "pays",
            label: t("close.customerPays"),
            ...changed(now.amountCents + taxNow, after.amountCents + taxAfter),
            look: "quiet" as const,
          },
        ]),
    ...(hasTechShare(preview)
      ? [{ key: "tech", label: share, ...changed(now.techShareCents, after.techShareCents) }]
      : []),
    {
      key: "you",
      label: t("close.youKeep"),
      // The tax is in the business's side: it keeps it, or hands it over.
      ...changed(now.businessKeepsCents + taxNow, after.businessKeepsCents + taxAfter),
      ...(after.businessKeepsCents >= 0 && { look: "positive" as const }),
    },
  ];
}

export interface FixForm {
  /** null: not touched, the price the job closed at shows. */
  priceText: string | null;
  reason: string;
}

export function fixPage(form: FixForm, preview: CorrectionPreview, techName: string | null) {
  const priceText = form.priceText ?? centsAsTyped(preview.now.amountCents);
  const cents = newCents(priceText, preview);
  const reason = cleanLines(form.reason);
  const techSees = hasTechShare(preview) && techName !== null;
  return {
    priceText,
    priceLabel: t(preview.now.taxCents ? "pastJob.fix.priceBeforeTax" : "pastJob.fix.price"),
    closedAt: t("pastJob.fix.closedAt", { amount: money(preview.now.amountCents) }),
    /** What the split is asked for. */
    cents,
    lines: cents === null ? null : splitLines(preview, cents, techName),
    reasonHint: techSees ? t("pastJob.fix.techSees", { name: techName }) : null,
    note: techSees ? t("pastJob.fix.balance", { name: techName }) : null,
    /** null: Save can send. */
    missing: missingOf(cents, reason),
    toSend: cents === null || reason === "" ? null : { cents, reason },
  };
}

function missingOf(cents: number | null, reason: string): string | null {
  if (cents === null) return t("pastJob.fix.missing.price");
  return reason === "" ? t("pastJob.fix.missing.reason") : null;
}

export type FixOutcome =
  | { kind: "saved" }
  /** The parts cost more than the new price: ask, then send it confirmed. */
  | { kind: "confirm" }
  /** `readAgain`: the job changed, or this may have saved with its answer lost. */
  | { kind: "problem"; line: string; readAgain: boolean };

function problemOf(code: string | null): FixOutcome {
  switch (code) {
    case "parts_above_amount_not_confirmed":
      return { kind: "confirm" };
    case "service_unavailable":
      return { kind: "problem", line: t("pastJob.fix.problem.offline"), readAgain: true };
    case null:
    case "internal_error":
      return { kind: "problem", line: t("pastJob.fix.problem.unsure"), readAgain: true };
    case "passed_job":
      return { kind: "problem", line: t("invoices.create.passedJob"), readAgain: false };
    default:
      return code === "illegal_status_change" || isGoneCode(code)
        ? { kind: "problem", line: t("pastJob.fix.problem.changed"), readAgain: true }
        : { kind: "problem", line: t("pastJob.fix.problem.failed"), readAgain: false };
  }
}

/** Sends one correction at a time. Until it is answered well the same one keeps its key: it saves once. */
export function fixSending(world: {
  call: ApiClient["call"];
  businessId: string;
  jobId: string;
  newKey: () => string;
}) {
  const { businessId, jobId } = world;
  const keys = actionKeys(world.newKey);
  let running = false;
  /** The correction whose parts question got a yes: Save sends it confirmed again, with its key. */
  let confirmed: string | null = null;

  return {
    /** Undefined: one is running already. */
    send: async (
      { cents, reason }: { cents: number; reason: string },
      saidYes: boolean,
    ): Promise<FixOutcome | undefined> => {
      if (running) return undefined;
      running = true;
      const which = `${cents} ${reason}`;
      if (saidYes) confirmed = which;
      try {
        await keys.withKey(which, async (idempotencyKey) =>
          valueOrThrow(
            await world.call(correctJobAmount, {
              params: { jobId },
              body: {
                businessId,
                amountCents: cents,
                reason,
                ...(confirmed === which && { confirmPartsAboveAmount: true }),
              },
              idempotencyKey,
            }),
          ),
        );
        return { kind: "saved" };
      } catch (error) {
        return problemOf(codeOf(error));
      } finally {
        running = false;
      }
    },
  };
}
