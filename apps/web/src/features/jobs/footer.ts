// Which buttons the job panel's footer has for a status (B374). Permissions are for display only:
// the API checks each call. Spec: agent-os/specs/2026-12-23-0011-web-side-panel-job
import type { JobStatus } from "@jovi/shared";
import { chooseTechShown } from "./assign";
import { cancelShown } from "./cancel";
import { type CloseRights, closeShown } from "./close";

export type FooterButton = "send" | "resend" | "close" | "paid" | "cancel" | "edit" | "correct";

export interface PanelFooter {
  /** The next step, the last button. */
  main: Extract<FooterButton, "send" | "resend" | "close" | "paid"> | null;
  /** Before it, in this order. */
  others: Exclude<FooterButton, "send" | "resend" | "close" | "paid">[];
}

export function panelFooter({
  status,
  canAssign,
  canCancel,
  canEdit,
  canCorrect,
  canClose,
  canSeeAll,
  canMarkPaid = false,
  freeTechs,
}: CloseRights & {
  status: JobStatus;
  canAssign: boolean;
  canCancel: boolean;
  canEdit: boolean;
  canCorrect: boolean;
  /** Closed as not paid (B933). */
  canMarkPaid?: boolean;
  /** How many techs Send would ask: none, no button. */
  freeTechs: number;
}): PanelFooter {
  const waits = chooseTechShown(status, canAssign);
  const send = status === "new" && freeTechs > 0 ? "send" : null;
  const closes = closeShown(status, { canClose, canSeeAll });
  const last = closes ? "close" : canMarkPaid ? "paid" : null;
  return {
    main: waits ? (status === "offered" ? "resend" : send) : last,
    others: [
      ...(cancelShown(status, canCancel) ? (["cancel"] as const) : []),
      ...(canEdit ? (["edit"] as const) : []),
      ...(status === "done" && canCorrect ? (["correct"] as const) : []),
    ],
  };
}
