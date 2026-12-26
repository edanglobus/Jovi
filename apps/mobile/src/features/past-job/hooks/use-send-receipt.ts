// Send receipt on Past job (B717): the typed email and how the last press went. Rules in ../past-job-receipt.ts.
import { useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useState } from "react";
import { api } from "../../auth";
import { receiptSending, type SendProblem } from "../past-job-receipt";

export function useSendReceipt(businessId: string, jobId: string) {
  const client = useQueryClient();
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<SendProblem>(null);
  const [flow] = useState(() =>
    receiptSending({
      call: api.call,
      businessId,
      jobId,
      newKey: randomUUID,
      readAgain: () =>
        Promise.all(
          ["pastJob", "jobMoney"].map((name) =>
            client.invalidateQueries({ queryKey: [name, businessId, jobId] }),
          ),
        ),
    }),
  );

  const send = async (needsEmail: boolean) => {
    setSending(true);
    setProblem(null);
    const went = await flow.send(needsEmail ? email : null);
    if (went === undefined) return;
    setProblem(went);
    setSending(false);
  };

  return {
    email,
    onEmail: (text: string) => {
      setEmail(text);
      setProblem(null);
    },
    sending,
    problem,
    onSend: (needsEmail: boolean) => void send(needsEmail),
  };
}
