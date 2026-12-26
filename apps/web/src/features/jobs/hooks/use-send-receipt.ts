// Send receipt on a done job (B717): one send at a time, with one Idempotency-Key until it is answered.
import { customerEmailSchema, type ReceiptView, receiptProblem } from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { t } from "../../../i18n";
import { useActionKeys, useOneAction, useOnline } from "../../ui";
import { sendTheReceipt } from "../api";

export function useSendReceipt(businessId: string, jobId: string, receipt: ReceiptView) {
  const client = useQueryClient();
  const keys = useActionKeys();
  const online = useOnline();
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const needsEmail = receipt.to === null;

  // The answer shows by the job's own read, so the panel and the timeline say the same.
  const readAgain = () => client.invalidateQueries({ queryKey: ["jobs"] });

  const { busy, run } = useOneAction({
    online,
    onStart: () => setProblem(null),
    onError: async (code) => {
      const why = receiptProblem(code);
      setProblem(t(`jobs.receipt.problem.${why}`));
      if (why === "changed" || why === "noEmail") await readAgain();
    },
  });

  const onSend = () => {
    const typed = needsEmail ? customerEmailSchema.safeParse(email) : null;
    if (typed && !typed.success) return setEmailError(t("jobs.receipt.emailInvalid"));
    const to = typed?.data ?? null;
    run(async () => {
      await keys.withKey([jobId, to], (key) => sendTheReceipt(businessId, jobId, to, key));
      await readAgain();
    });
  };

  return {
    needsEmail,
    email,
    emailError,
    onEmail: (text: string) => {
      setEmail(text);
      setEmailError(null);
    },
    problem,
    busy,
    canPress: online && !busy,
    onSend,
  };
}
