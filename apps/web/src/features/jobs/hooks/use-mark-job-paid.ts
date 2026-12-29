// Mark paid on a job closed as not paid (B933), from its row or its panel: one window for both. The jobs and the
// money it changed are read again after it (../read-again.ts).
import {
  isPaidElsewhere,
  missingForPaid,
  type PaidDraft,
  type PaymentMethod,
  paidBody,
  paidTotal,
  pickMethod,
  pickPaidTo,
  startPaid,
} from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type RefObject, useState } from "react";
import { t } from "../../../i18n";
import { useFocusBack } from "../../invoices";
import { myBusinessesQuery, useActionKeys, useOneAction, useOnline } from "../../ui";
import { sendJobPaid } from "../api";
import { techFirstName } from "../jobs";
import { paidProblem, type UnpaidJob } from "../mark-paid";
import { readMoneyAgain } from "../read-again";
import { isOwnersOwn } from "./use-close-job";

type Open = { job: UnpaidJob; press: string; draft: PaidDraft };

/** `isRefused`: the list or the job it was opened from is not theirs to read any more. `page`: a list gets the
 * focus back there; a panel looks after its own. */
export function useMarkJobPaid(
  businessId: string | null,
  userId: string | null,
  isRefused: boolean,
  page: RefObject<HTMLDivElement | null> | null = null,
) {
  const client = useQueryClient();
  const online = useOnline();
  const keys = useActionKeys();
  const [open, setOpen] = useState<Open | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [isGone, setIsGone] = useState(false);
  const [asking, setAsking] = useState(false);
  if (isRefused && open !== null) setOpen(null);

  const names = useQuery({ ...myBusinessesQuery, enabled: open !== null });
  const business = names.data?.businesses.find((one) => one.id === businessId);
  const isOwn = open !== null && isOwnersOwn(business, open.job, userId);

  const { busy, isAlive, isRunning, run } = useOneAction({
    online,
    onStart: () => setProblem(null),
    onError: (code) => {
      if (code === "parts_above_amount_not_confirmed") return setAsking(true);
      setProblem(paidProblem(code));
      setIsGone(isPaidElsewhere(code));
      // It may be paid by now.
      if (businessId !== null) void readMoneyAgain(client, businessId);
    },
  });

  const focus = useFocusBack(!busy && open === null, false, page);

  const change = (next: (draft: PaidDraft) => PaidDraft) => {
    setProblem(null);
    setOpen((now) => now && { ...now, draft: next(now.draft) });
  };
  const body = open && businessId ? paidBody(businessId, open.draft, { who: !isOwn }) : null;
  const send = (confirmPartsAboveAmount: boolean) => {
    if (open === null || body === null) return;
    const full = { ...body, confirmPartsAboveAmount };
    setAsking(false);
    run(async () => {
      await keys.withKey(["job paid", open.press, JSON.stringify(full)], (key) =>
        sendJobPaid(open.job.id, full, key),
      );
      if (isAlive()) setOpen(null);
      await readMoneyAgain(client, body.businessId);
    });
  };

  return {
    onAsk: (job: UnpaidJob) => {
      if (isRunning()) return;
      if (page) focus.remember();
      setProblem(null);
      setIsGone(false);
      setAsking(false);
      setOpen({ job, press: crypto.randomUUID(), draft: startPaid(job.notPaid) });
    },
    form: open && {
      job: open.job,
      draft: open.draft,
      totalCents: paidTotal(open.draft, open.job.notPaid),
      /** Between a tech and the business; of an owner's own job nobody asks. */
      asksWhoPaid: !isOwn,
      techName: techFirstName(open.job) ?? t("jobs.money.theTech"),
      businessName: business?.name ?? t("jobs.close.theBusiness"),
      missing: missingForPaid(open.draft),
      problem,
      isGone,
      busy,
      asking,
      // Until it is known whose job it is, the window can't ask all it must.
      canSend: body !== null && online && !busy && !isGone && !names.isLoading,
      onAmount: (amount: string) => change((draft) => ({ ...draft, amount })),
      onMethod: (method: PaymentMethod) => change((draft) => pickMethod(draft, method)),
      onPaidTo: (paidTo: PaidDraft["paidTo"]) => change((draft) => pickPaidTo(draft, paidTo)),
      onSend: () => send(false),
      onSendAnyway: () => send(true),
      onKeepForm: () => setAsking(false),
      onCancel: () => {
        // An answer on its way decides what shows.
        if (!isRunning()) setOpen(null);
      },
    },
  };
}
export type MarkJobPaidView = ReturnType<typeof useMarkJobPaid>;
