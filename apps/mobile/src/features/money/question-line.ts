// "Question a line" (B69): a tech asks the owner to fix the amount of one of their done jobs. The
// words, the form's rules and what Send does; the screen only shows them.
// Spec: agent-os/specs/2026-12-15-1025-ask-amount-fix
// Design: design/mobile/new-technician-life-and-notifications/earnings-settle-up-dispute-a-line.png
import {
  type ApiResult,
  type Cents,
  cleanLines,
  createFixRequest,
  type FixReason,
  type FixRequest,
  fixReasons,
  formatMoney,
  type JobLine,
} from "@jovi/shared";
import { t } from "../../i18n";

/** Where a tapped line opens the screen (route app/question-line/[jobId].tsx). */
export const questionLineHref = (businessId: string, jobId: string) =>
  ({ pathname: "/question-line/[jobId]", params: { jobId, businessId } }) as const;

/** What the tech's own balance card passes to its lines: a tapped job opens the screen. */
export const openQuestionLine =
  (businessId: string, push: (href: ReturnType<typeof questionLineHref>) => void) =>
  (jobId: string) =>
    push(questionLineHref(businessId, jobId));

export const jobLineKey = (businessId: string, jobId: string) =>
  ["jobLine", businessId, jobId] as const;

/** What the tech picked and typed. sent: the ask is with the owner, so the form is read-only. */
export type QuestionForm = { reason: FixReason | null; note: string; sent: boolean };

/** Empty, or filled in and read-only when the tech already asked about this line. */
export function initialForm(line: JobLine): QuestionForm {
  const open = line.openFixRequest;
  if (!open) return { reason: null, note: "", sent: false };
  return { reason: open.reason, note: open.note ?? "", sent: true };
}

/** As the close page says it, also true once settled. Not a sign: the Money tab's follows the balance. */
function lineAmount(cents: number): string {
  const amount = formatMoney(Math.abs(cents) as Cents);
  if (cents === 0) return amount;
  return t(cents < 0 ? "money.question.youGive" : "money.question.youGet", { amount });
}

export type QuestionScreen = {
  header: string;
  /** The job in one sentence, under the title of the new look's sheet. */
  about: string;
  title: string;
  detail: string;
  amount: string;
  chips: { reason: FixReason; label: string; selected: boolean }[];
  noteLabel: string;
  readOnly: boolean;
  send: { label: string; disabled: boolean };
};

export function questionScreen(input: {
  line: JobLine;
  form: QuestionForm;
  sending: boolean;
}): QuestionScreen {
  const { line, form } = input;
  const owner = line.ownerName;
  const sendLabel = form.sent
    ? owner === null
      ? t("money.question.sentToOwner")
      : t("money.question.sentTo", { name: owner })
    : owner === null
      ? t("money.question.sendToOwner")
      : t("money.question.sendTo", { name: owner });
  return {
    header: t("money.question.header", { business: line.businessName }),
    about: t("money.question.about", {
      line: `${line.jobTypeName} #${line.jobNumber}`,
      amount: formatMoney(line.amountCents as Cents),
      mine: lineAmount(line.lineCents),
    }),
    title: t("money.question.line", { number: line.jobNumber, type: line.jobTypeName }),
    detail: t("money.question.detail", {
      percent: line.techPercent,
      amount: formatMoney(line.amountCents as Cents),
    }),
    amount: lineAmount(line.lineCents),
    chips: fixReasons.map((reason) => ({
      reason,
      label: t(`money.question.reason.${reason}`),
      selected: form.reason === reason,
    })),
    noteLabel: t("money.question.note"),
    readOnly: form.sent,
    send: { label: sendLabel, disabled: form.sent || form.reason === null || input.sending },
  };
}

export type QuestionLoadState = {
  state: "loading" | "offline" | "failed" | "ready";
  text: string | null;
  retry: string | null;
};

export function questionLoadState(query: {
  isPending: boolean;
  hasData: boolean;
  errorCode: string | null;
}): QuestionLoadState {
  if (query.hasData) return { state: "ready", text: null, retry: null };
  if (query.isPending) return { state: "loading", text: t("money.question.loading"), retry: null };
  const offline = query.errorCode === "service_unavailable";
  return {
    state: offline ? "offline" : "failed",
    text: offline ? t("money.question.offline") : t("money.question.failed"),
    retry: t("money.retry"),
  };
}

export type AskFixOutcome =
  | { kind: "sent" }
  | { kind: "already_asked" }
  | { kind: "failed"; text: string };

type AskInput = {
  params: { jobId: string };
  body: { businessId: string; reason: FixReason; note: string | null };
  idempotencyKey: string;
};

/** One screen's Send. `call` is `api.call`; one key per screen, so a retry never asks twice. */
export function askFixFlow(options: {
  businessId: string;
  jobId: string;
  call: (
    route: typeof createFixRequest,
    input: AskInput,
  ) => Promise<ApiResult<{ fixRequest: FixRequest }>>;
  newKey: () => string;
  back: () => void;
}) {
  const { businessId, jobId, call, newKey, back } = options;
  let key: string | null = null;
  return {
    async send(form: QuestionForm): Promise<AskFixOutcome> {
      if (form.reason === null) return { kind: "failed", text: t("money.question.pickReason") };
      key ??= newKey();
      const note = cleanLines(form.note);
      let answer: Awaited<ReturnType<typeof call>>;
      try {
        answer = await call(createFixRequest, {
          params: { jobId },
          body: { businessId, reason: form.reason, note: note === "" ? null : note },
          idempotencyKey: key,
        });
      } catch {
        // No answer (e.g. no network): keep the key so Try again can't ask twice.
        return { kind: "failed", text: t("money.question.sendFailed") };
      }
      if (answer.ok) {
        back();
        return { kind: "sent" };
      }
      if (answer.error.code === "fix_already_asked") return { kind: "already_asked" };
      return { kind: "failed", text: t("money.question.sendFailed") };
    },
  };
}
