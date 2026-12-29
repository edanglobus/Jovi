// Mark paid on a job closed as not paid (B933), in the web's words. The rules are in @jovi/shared `mark-paid`.
// Spec: agent-os/specs/2026-12-29-1700-close-not-paid
import { isPaidElsewhere, type NotPaid } from "@jovi/shared";
import { t } from "../../i18n";
import { isNetworkFailure } from "../ui";
import { mayHaveSaved } from "./close";

/** The job as its row or its panel has it. */
export interface UnpaidJob {
  id: string;
  techId: string | null;
  techName: string | null;
  customerName: string | null;
  notPaid: NotPaid;
}

export function paidProblem(code: string | null): string {
  if (isPaidElsewhere(code)) return t("jobs.close.changed");
  if (isNetworkFailure(code)) return t("jobs.share.offline");
  if (code === "rate_limited") return t("jobs.close.tooMany");
  if (mayHaveSaved(code)) return t("jobs.markPaid.noAnswer");
  return t("jobs.markPaid.failed");
}
