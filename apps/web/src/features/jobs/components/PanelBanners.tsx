// What just happened, on top of the job panel's parts (B374): a cancel (B227), a tech share that
// came too late (B296), why a tech gave the job back (B198), who was asked (B255) and failed sends.
import type { JobDetail } from "@jovi/shared";
import { DrawerSection } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { type Action, Banner, type BannerType } from "../../ui";
import type { CancelView } from "../hooks/use-cancel";
import type { ChooseTechView } from "../hooks/use-choose-tech";
import type { CloseNotice } from "../hooks/use-close-job";
import type { ShareView } from "../hooks/use-job-share";
import type { ResendView } from "../hooks/use-resend";
import type { SendFreeView } from "../hooks/use-send-free";
import { givenBackText, offerBanner } from "../offers";

type Shown = { key: string; type: BannerType; title: string; body: string; action?: Action };

const tryAgain = (onRetry: (() => void) | undefined): Pick<Shown, "action"> =>
  onRetry ? { action: { label: t("calendar.assign.tryAgain"), onPress: onRetry } } : {};

/** What a cancel did, and an older one refused after its check went (B587). */
function cancels(cancel: CancelView | undefined): (Shown | null)[] {
  const done = cancel?.banner;
  return [
    done
      ? { key: "cancel", type: done.done ? "success" : "warning", title: done.text, body: "" }
      : null,
    cancel?.notice ? { key: "late cancel", type: "error", ...cancel.notice } : null,
  ];
}

/** A failed assign or send, with Try again only when no answer came, and an older Resend that landed late. */
function sends(
  choose: ChooseTechView | undefined,
  sendFree: SendFreeView | undefined,
  resend: ResendView | undefined,
): (Shown | null)[] {
  const assign = choose?.failure;
  const send = sendFree?.failure;
  return [
    assign
      ? {
          key: "assign",
          type: "error",
          title: t(assign.isMove ? "jobs.tech.failed" : "calendar.assign.failed"),
          body: assign.reason,
          ...tryAgain(assign.onRetry),
        }
      : null,
    send
      ? { key: "send", type: "error", title: send.message, body: "", ...tryAgain(send.onRetry) }
      : null,
    resend?.sentLate
      ? { key: "sent late", type: "success", title: t("jobs.resend.lateSent"), body: "" }
      : null,
    resend?.notice ? { key: "late resend", type: "error", ...resend.notice } : null,
  ];
}

export function PanelBanners({
  job,
  cancel,
  closeNotice,
  correctionNotice,
  editNotice,
  share,
  choose,
  sendFree,
  resend,
  stepProblem = null,
  timeZone,
  now,
}: {
  job: JobDetail;
  cancel: CancelView | undefined;
  /** "Job closed", or an older try that failed (B321). */
  closeNotice: CloseNotice | null | undefined;
  /** An older correction that failed after its form went (B469). */
  correctionNotice: { title: string; body: string } | null;
  /** An older edit refused after its form went (B550). */
  editNotice: { title: string; body: string } | null;
  share: ShareView | undefined;
  choose: ChooseTechView | undefined;
  sendFree: SendFreeView | undefined;
  resend: ResendView | undefined;
  /** The person's own step that was not saved (B905). */
  stepProblem?: string | null;
  timeZone: string;
  now: Date;
}) {
  const given = givenBackText(job.givenBack, timeZone, now);
  const offer = offerBanner(job, now, false);
  const failed = resend?.outcome?.message;
  const all: (Shown | null)[] = [
    ...cancels(cancel),
    closeNotice
      ? {
          key: "close",
          type: closeNotice.done ? "success" : "error",
          title: closeNotice.title,
          body: closeNotice.body,
        }
      : null,
    correctionNotice ? { key: "correct", type: "error", ...correctionNotice } : null,
    editNotice ? { key: "edit", type: "error", ...editNotice } : null,
    share?.outcome ? { key: "share", type: "warning", title: share.outcome, body: "" } : null,
    stepProblem ? { key: "step", type: "error", title: stepProblem, body: "" } : null,
    ...sends(choose, sendFree, resend),
    given ? { key: "given", type: "info", ...given } : null,
    offer
      ? {
          key: "offer",
          type: failed ? "warning" : "info",
          title: offer.title,
          body: failed ?? offer.body,
        }
      : null,
  ];
  const shown = all.filter((one) => one !== null);
  if (shown.length === 0) return null;
  return (
    // Each banner brings its own space under it.
    <DrawerSection isBare style={{ paddingBlockEnd: "var(--space-xs)" }}>
      {shown.map(({ key, ...banner }) => (
        <Banner key={key} {...banner} />
      ))}
    </DrawerSection>
  );
}
