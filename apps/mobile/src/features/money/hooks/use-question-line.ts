// "Question a line" (B69): reads the tech's line with getJobLine and sends createFixRequest with
// one key per screen. The words and rules live in ../question-line.ts.
import { getJobLine } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ApiFailure, api, valueOrThrow } from "../../auth";
import {
  askFixFlow,
  initialForm,
  jobLineKey,
  type QuestionForm,
  questionLoadState,
} from "../question-line";

export function useQuestionLine(businessId: string, jobId: string) {
  const router = useRouter();
  const query = useQuery({
    queryKey: jobLineKey(businessId, jobId),
    queryFn: async () =>
      valueOrThrow(await api.call(getJobLine, { params: { jobId }, query: { businessId } })).line,
    // Each visit reads the line again: the owner may have answered the ask since.
    gcTime: 0,
  });
  const [flow] = useState(() =>
    askFixFlow({
      businessId,
      jobId,
      call: (route, input) => api.call(route, input),
      newKey: randomUUID,
      back: () => router.back(),
    }),
  );
  // null until the tech touches the form: until then it shows what was loaded.
  const [edited, setEdited] = useState<QuestionForm | null>(null);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const errorCode = query.error instanceof ApiFailure ? query.error.code : null;
  const load = questionLoadState({ isPending: query.isPending, hasData: !!query.data, errorCode });
  const form = edited ?? (query.data ? initialForm(query.data) : null);

  const change = (next: Partial<QuestionForm>) => {
    if (!form || form.sent) return;
    setEdited({ ...form, ...next });
  };

  const send = async () => {
    if (!form || form.sent || sending) return;
    setSending(true);
    setFailed(null);
    try {
      const outcome = await flow.send(form);
      if (outcome.kind === "already_asked") setEdited({ ...form, sent: true });
      if (outcome.kind === "failed") setFailed(outcome.text);
    } finally {
      setSending(false);
    }
  };

  return { query, load, line: query.data ?? null, form, sending, failed, change, send };
}
