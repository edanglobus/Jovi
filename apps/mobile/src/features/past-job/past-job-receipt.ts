// Past job's Receipt card (B717): where it stands, and sending it. The customer gets one only this way.
// Plain TS: the card draws it. Spec: agent-os/specs/2026-12-26-0845-owner-sends-receipt
import {
  type ApiClient,
  actionKeys,
  codeOf,
  customerEmailSchema,
  DEFAULT_LOCALE,
  formatDate,
  formatTime,
  type ReceiptView,
  receiptProblem,
  sendReceipt,
  valueOrThrow,
} from "@jovi/shared";
import { t } from "../../i18n";

function timeOf(at: string, timeZone: string) {
  const zone = { locale: DEFAULT_LOCALE, timeZone };
  return { time: formatTime(at, zone), day: formatDate(at, { ...zone, show: "monthDay" }) };
}

export interface ReceiptCard {
  /** null: only the email field and the button. */
  line: string | null;
  isError: boolean;
  /** The customer has no saved email: the owner types one. */
  needsEmail: boolean;
  /** null: nothing to press while it is on its way or waits. */
  button: string | null;
}

function lineOf(receipt: ReceiptView, timeZone: string): string | null {
  const { to: email } = receipt;
  switch (receipt.state) {
    case "never":
      return email ? t("pastJob.receipt.goesTo", { email }) : null;
    case "onItsWay":
      return email
        ? t("pastJob.receipt.onItsWay", { email })
        : t("pastJob.receipt.onItsWayNoEmail");
    case "waits":
      return t("pastJob.receipt.waits", timeOf(receipt.until, timeZone));
    case "failed":
      return t("pastJob.receipt.failed");
    case "sent": {
      const at = timeOf(receipt.at, timeZone);
      return email
        ? t("pastJob.receipt.sent", { ...at, email })
        : t("pastJob.receipt.sentNoEmail", at);
    }
  }
}

export function receiptCard(receipt: ReceiptView, timeZone: string): ReceiptCard {
  const { state, canSend } = receipt;
  const press = t(state === "never" ? "pastJob.receipt.send" : "pastJob.receipt.sendAgain");
  return {
    line: lineOf(receipt, timeZone),
    isError: state === "failed",
    needsEmail: canSend && receipt.to === null,
    button: canSend ? press : null,
  };
}

/** `field`: under the email; `card`: why the send was refused. null: it was sent. */
export type SendProblem = { at: "field" | "card"; line: string } | null;

/** One send, with one Idempotency-Key until it is answered well. */
export function receiptSending(world: {
  call: ApiClient["call"];
  businessId: string;
  jobId: string;
  newKey: () => string;
  /** Reads the job and its money again: they say where the receipt stands. */
  readAgain: () => Promise<unknown>;
}) {
  const { businessId, jobId } = world;
  const keys = actionKeys(world.newKey);
  let running = false;

  async function send(typed: string | null): Promise<SendProblem> {
    const email = typed === null ? null : customerEmailSchema.safeParse(typed);
    if (email && !email.success) return { at: "field", line: t("newJob.problem.emailInvalid") };
    const to = email?.data;
    try {
      await keys.withKey([to ?? null], async (idempotencyKey) =>
        valueOrThrow(
          await world.call(sendReceipt, {
            params: { jobId },
            body: to === undefined ? { businessId } : { businessId, customerEmail: to },
            idempotencyKey,
          }),
        ),
      );
    } catch (error) {
      const code = codeOf(error);
      if (code === "service_unavailable") {
        return { at: "card", line: t("pastJob.receipt.problem.offline") };
      }
      const why = receiptProblem(code);
      if (why === "changed" || why === "noEmail") await world.readAgain();
      return { at: "card", line: t(`pastJob.receipt.problem.${why}`) };
    }
    await world.readAgain();
    return null;
  }

  return {
    /** `typed`: null when the customer has a saved email. Undefined: one is running already. */
    send: async (typed: string | null): Promise<SendProblem | undefined> => {
      if (running) return undefined;
      running = true;
      try {
        return await send(typed);
      } finally {
        running = false;
      }
    },
  };
}
