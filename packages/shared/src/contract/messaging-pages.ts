// The HTML pages of messaging, for customers with no login: unsubscribe, receipt and estimate. Apart
// from messaging.ts so the web app, which reads notifications, does not load them.
import { z } from "zod";
import { estimateDecisions } from "./estimates";
import { definePage, pageTokenSchema } from "./page";

// Email unsubscribe pages (B125, ADR 0020 point 4, CAN-SPAM). No login: the token is the proof.
// Spec: agent-os/specs/2026-12-15-1950-email-unsubscribe
const unsubscribeParams = z.object({ token: pageTokenSchema });

export const showUnsubscribe = definePage({
  id: "showUnsubscribe",
  method: "get",
  path: "/email/unsubscribe/{token}",
  tag: "messaging",
  summary:
    "The footer link: a page with the business name and one Unsubscribe button. Changes nothing (mail scanners open links)",
  params: unsubscribeParams,
});

export const confirmUnsubscribe = definePage({
  id: "confirmUnsubscribe",
  method: "post",
  path: "/email/unsubscribe/{token}",
  tag: "messaging",
  summary:
    "The button, and the mail app's one-click unsubscribe (List-Unsubscribe-Post): adds the address to the business's suppression list",
  params: unsubscribeParams,
});

// The receipt page (B126, product spec F6 "Receipt is a web page with a unique link", ADR 0020).
// No login: the sealed token names the business and the job. Read only.
// Spec: agent-os/specs/2026-12-19-0135-receipt-email
export const showReceipt = definePage({
  id: "showReceipt",
  method: "get",
  path: "/r/{token}",
  tag: "messaging",
  summary:
    "The receipt link in the receipt email: the done job's receipt in the business's name. Changes nothing; 7 days after the close or the last send, or once the customer has another email, it shows only how to reach the business",
  params: z.object({ token: pageTokenSchema }),
});

// The estimate page (B333): no login, the sealed token names one sent version. A GET changes
// nothing (mail scanners open links); only the POST decides.
// Spec: agent-os/specs/2026-12-23-1332-estimate-approve-page
const estimatePageParams = z.object({ token: pageTokenSchema });

/** The form the page's two buttons post (application/x-www-form-urlencoded). */
export const estimateAnswerFormSchema = z.object({ decision: z.enum(estimateDecisions) });

export const showEstimate = definePage({
  id: "showEstimate",
  method: "get",
  path: "/e/{token}",
  tag: "messaging",
  summary:
    "The link in the estimate email: the sent version in the business's name, with Approve and Decline while it can be decided. Changes nothing; expired, replaced, closed or mailed to an address that is no longer the customer's shows only how to reach the business",
  params: estimatePageParams,
});

export const answerEstimate = definePage({
  id: "answerEstimate",
  method: "post",
  path: "/e/{token}",
  tag: "messaging",
  summary:
    "The page's Approve or Decline: decides that version once. The same answer again shows the first; the other one is refused",
  params: estimatePageParams,
});

export const messagingPages = [
  showUnsubscribe,
  confirmUnsubscribe,
  showReceipt,
  showEstimate,
  answerEstimate,
] as const;
