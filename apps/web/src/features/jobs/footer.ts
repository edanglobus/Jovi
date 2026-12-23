// Which buttons the job panel's footer has for a status (B374). Permissions are for display only:
// the API checks each call. Spec: agent-os/specs/2026-12-23-0011-web-side-panel-job
import type { JobStatus } from "@jovi/shared";
import { chooseTechShown } from "./assign";
import { cancelShown } from "./cancel";
import { type CloseRights, closeShown } from "./close";

export type FooterButton = "send" | "resend" | "close" | "cancel" | "edit" | "correct";

export interface PanelFooter {
  /** The next step, the last button. */
  main: Extract<FooterButton, "send" | "resend" | "close"> | null;
  /** Before it, in this order. */
  others: Exclude<FooterButton, "send" | "resend">[];
}

export function panelFooter({
  status,
  canAssign,
  canCancel,
  canEdit,
  canCorrect,
  canClose,
  canSeeAll,
  freeTechs,
}: CloseRights & {
  status: JobStatus;
  canAssign: boolean;
  canCancel: boolean;
  canEdit: boolean;
  canCorrect: boolean;
  /** How many techs Send would ask: none, no button. */
  freeTechs: number;
}): PanelFooter {
  const waits = chooseTechShown(status, canAssign);
  const send = status === "new" && freeTechs > 0 ? "send" : null;
  const closes = closeShown(status, { canClose, canSeeAll });
  // Before Arrived the usual next step is the tech's: Close the job is there, but not the main one.
  const closeIsMain = closes && status === "arrived";
  return {
    main: waits ? (status === "offered" ? "resend" : send) : closeIsMain ? "close" : null,
    others: [
      ...(cancelShown(status, canCancel) ? (["cancel"] as const) : []),
      ...(canEdit ? (["edit"] as const) : []),
      ...(status === "done" && canCorrect ? (["correct"] as const) : []),
      ...(closes && !closeIsMain ? (["close"] as const) : []),
    ],
  };
}
