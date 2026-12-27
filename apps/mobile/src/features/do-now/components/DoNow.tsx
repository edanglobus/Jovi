// Do it now (B764): the button of a later job on Today, and the dialog before its planned time becomes
// now.
// Nothing is kept to send later: "now" would be wrong by then.
import { type DoNowProblem, doJobNow, doNowProblem } from "@jovi/shared";
import { Button, Dialog } from "@jovi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { t } from "../../../i18n";
import { api, useSignedIn } from "../../auth";
import type { NowJob } from "../now-job";

type Step = "ask" | DoNowProblem;

function wordsOf({ tech, planned }: NowJob, step: Step) {
  if (step === "changed") return { title: t("doNow.changed"), body: t("doNow.changedBody") };
  const name = tech?.name ?? "";
  if (step === "busy") {
    return tech
      ? { title: t("doNow.busy", { name }), body: t("doNow.busyBody", { name }) }
      : { title: t("doNow.busySelf"), body: t("doNow.busySelfBody") };
  }
  const body = t(tech ? "doNow.bodyTold" : "doNow.body", { planned, name });
  return { title: t("doNow.title"), body };
}

/** The button on a row, or on the card of the next job (`xl`). */
export function DoNowButton({
  job,
  size = "sm",
  onPress,
}: {
  job: NowJob;
  size?: "sm" | "xl";
  onPress: (job: NowJob) => void;
}) {
  const button = t("doNow.button");
  return (
    <Button
      size={size}
      variant="secondary"
      aria-label={t("today.buttonFor", { button, title: job.title })}
      onPress={() => onPress(job)}
    >
      {button}
    </Button>
  );
}

/**
 * The page holds one, not each row: the lists are read again every few seconds, and a row that changed
 * or left must not change what the person was asked. `job` is as it was when pressed.
 */
export function DoNowDialog({ job, onClose }: { job: NowJob; onClose: () => void }) {
  const client = useQueryClient();
  const userId = useSignedIn()?.userId ?? "";
  const [step, setStep] = useState<Step>("ask");
  const [sending, setSending] = useState(false);

  const close = () => {
    if (!sending) onClose();
  };
  const send = async () => {
    if (sending) return;
    setSending(true);
    const { id, businessId, tech } = job;
    const body = { businessId, techId: tech?.id ?? userId, allowOverlap: step === "busy" };
    const answer = await api.call(doJobNow, { params: { jobId: id }, body }).catch(() => null);
    setSending(false);
    const next = answer?.ok ? null : doNowProblem(answer?.error.code ?? null);
    // Today, the schedule, the calendar and Jobs can all hold it. A lost answer may have worked too.
    if (next !== "busy") void client.invalidateQueries();
    if (next) setStep(next);
    else onClose();
  };

  const isGone = step === "changed";
  const go = {
    label: t(step === "busy" ? "doNow.anyway" : "doNow.button"),
    loading: sending,
    onPress: () => void send(),
  };
  return (
    <Dialog
      visible
      {...wordsOf(job, step)}
      failed={step === "offline" || step === "failed" ? t(`doNow.${step}`) : null}
      main={isGone ? { label: t("doNow.close"), onPress: close } : go}
      second={isGone ? undefined : { label: t("doNow.keep"), disabled: sending, onPress: close }}
      onClose={close}
    />
  );
}
