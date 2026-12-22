// Give job back (B115): one flow per screen visit, so Try again keeps the Idempotency-Key. The
// rules live in ../hand-back.ts. Spec: agent-os/specs/2026-12-15-1025-hand-back
import { useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { t } from "../../../i18n";
import { api, useSignedIn } from "../../auth";
import { dropEarlierRow, leaveSavedReads } from "../../my-schedule";
import { type HandBackChoice, type HandBackOutcome, handBackFlow } from "../hand-back";
import { handBackToast } from "../hand-back-toast";
import { workKey } from "../moved-job";

export function useHandBack(businessId: string, jobId: string) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const userId = useSignedIn()?.userId;
  const [outcome, setOutcome] = useState<HandBackOutcome | null>(null);
  const [sending, setSending] = useState(false);
  const flow = useRef<ReturnType<typeof handBackFlow> | null>(null);
  flow.current ??= handBackFlow({
    businessId,
    jobId,
    call: (route, input) => api.call(route, input),
    newKey: randomUUID,
    jobLeft: async (...job) => {
      if (userId) await leaveSavedReads(userId, ...job);
    },
    reread: () => queryClient.invalidateQueries({ queryKey: workKey(businessId, jobId) }),
  });

  const give = async (choice: HandBackChoice | null, note: string) => {
    setSending(true);
    try {
      const done = await flow.current?.give(choice, note);
      if (!done || done.kind === "busy") return;
      if (done.kind === "given_back") {
        // The job is no longer theirs: drop its address and phone from the cache, not re-read.
        queryClient.removeQueries({ queryKey: workKey(businessId, jobId) });
        await dropEarlierRow(queryClient, businessId, jobId);
        handBackToast.show(done.note);
        router.dismissTo(done.home);
        return;
      }
      // The job moved on or is no longer theirs: back to the job screen, read again.
      if (done.kind === "reload") {
        router.back();
        return;
      }
      setOutcome(done);
    } catch {
      // A throw outside the API answer: say it failed; Try again keeps the same key.
      setOutcome({ kind: "failed", text: t("techJob.handBack.error.title") });
    } finally {
      setSending(false);
    }
  };

  // Keep the job: nothing is sent, the screen closes.
  const keep = () => router.back();

  return { give, keep, sending, outcome, clearOutcome: () => setOutcome(null) };
}
