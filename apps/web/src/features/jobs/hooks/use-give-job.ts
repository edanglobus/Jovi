// A job given to a tech straight from its row in Today (B904) or Jobs (B910): a name picked there, or the row
// dropped on a name.
// The same calls, overlap question and failure words as the Assign drawer. The row moves only once the API
// said yes, so a failed one is still where it was.
import {
  ApiFailure,
  type BoardJob,
  codeOf,
  type FreeTech,
  type FreeTechs,
  waitsForTech,
} from "@jovi/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { personName } from "../../../i18n";
import { assignTech, moveJob, readFreeTechs, readJobDetail } from "../api";
import { JOB_CHANGED, moveCheck } from "../assign";
import { jobTitle } from "../jobs";
import { type LateAssign, useLateAssigns } from "./use-late-assigns";

/** What a give has to know of the job. */
export type GiveableJob = Pick<
  BoardJob,
  "id" | "number" | "status" | "techId" | "techName" | "customerName" | "jobType"
>;

export interface GiveTo {
  id: string;
  name: string;
}

/** A job that has its tech now. */
export interface Given<Job extends GiveableJob = GiveableJob> {
  businessId: string;
  job: Job;
  to: GiveTo;
}

interface Give<Job extends GiveableJob> extends Given<Job> {
  allowOverlap: boolean;
}

/** What is asked before it is sent. */
export type GiveQuestion<Job extends GiveableJob = GiveableJob> =
  /** The tech who has it is already driving there. */
  | { kind: "moving"; job: Job; to: GiveTo }
  | { kind: "busy"; job: Job; to: GiveTo; tech: FreeTech; free: FreeTechs };

/** Answers the job as it is now when its tech has just left for it: nothing is sent, the person says yes first. */
async function sendOne<Job extends GiveableJob>(give: Give<Job>): Promise<Job | null> {
  const { businessId, job, to, allowOverlap } = give;
  if (waitsForTech(job.status)) {
    await assignTech(businessId, job.id, to.id, allowOverlap);
    return null;
  }
  // The row can be a moment old, so the job is read again, as Change tech in its panel does.
  const { status, techId } = await readJobDetail(businessId, job.id);
  const check = moveCheck(job, { status, techId });
  // Once the tech is there, a row gives the job to nobody: that is done in its panel.
  if (check === "changed" || (check === "ask" && status !== "on_the_way")) {
    throw new ApiFailure(JOB_CHANGED);
  }
  if (check === "ask") return { ...job, status };
  await moveJob(businessId, job.id, to.id, allowOverlap);
  return null;
}

export function useGiveJob<Job extends GiveableJob>(
  /** Null while the page shows no jobs: every question goes away for good. */
  businessId: string | null,
  onGiven: (given: Given<Job>) => void,
) {
  const client = useQueryClient();
  // One after the other: two jobs sent one after the other can both have a question.
  const [asked, setAsked] = useState<{ businessId: string; question: GiveQuestion<Job> }[]>([]);
  if (asked.some((one) => one.businessId !== businessId)) setAsked([]);
  const shown = asked.find((one) => one.businessId === businessId)?.question ?? null;
  const ask = (of: string, question: GiveQuestion<Job>) =>
    setAsked((all) => [...all, { businessId: of, question }]);
  const drop = (jobId: string) =>
    setAsked((all) => all.filter(({ question }) => question.job.id !== jobId));
  const late = useLateAssigns(businessId, null);
  // The business of now, for an answer that lands after another one was picked.
  const current = useRef(businessId);
  useEffect(() => {
    current.current = businessId;
    return () => {
      current.current = null;
    };
  }, [businessId]);
  // Set at once, before React shows it: two quick drops send one call.
  const onItsWay = useRef(new Set<string>());
  const [sending, setSending] = useState<ReadonlySet<string>>(new Set());
  const mark = (jobId: string, isOn: boolean) => {
    if (isOn) onItsWay.current.add(jobId);
    else onItsWay.current.delete(jobId);
    setSending(new Set(onItsWay.current));
  };

  const readAgain = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ["dashboard"] }),
      client.invalidateQueries({ queryKey: ["jobs"] }),
    ]);

  const fail = ({ businessId: of, job }: Give<Job>, code: string | null) => {
    const send: LateAssign = {
      businessId: of,
      jobId: job.id,
      jobTitle: jobTitle(job),
      isMove: !waitsForTech(job.status),
    };
    late.add({ code, send });
    void readAgain();
  };

  const change = useMutation({
    mutationFn: (give: Give<Job>) => sendOne(give),
    onSuccess: async (left, { businessId: of, job, to }) => {
      if (of === current.current) {
        if (left) ask(of, { kind: "moving", job: left, to });
        else onGiven({ businessId: of, job, to });
      }
      await readAgain();
    },
    onError: async (error, give) => {
      const code = codeOf(error);
      if (code !== "tech_busy") return fail(give, code);
      try {
        const free = await readFreeTechs(give.businessId, give.job.id);
        const tech = free.techs.find(({ id }) => id === give.to.id);
        if (!tech) return fail(give, code);
        const { businessId: of, job, to } = give;
        if (of === current.current) {
          ask(of, { kind: "busy", job, to, tech, free });
        }
      } catch {
        fail(give, code);
      }
    },
    onSettled: (_answer, _error, { job }) => mark(job.id, false),
  });

  const send = (job: Job, to: GiveTo, allowOverlap: boolean) => {
    if (businessId === null || onItsWay.current.has(job.id)) return;
    drop(job.id);
    late.drop(job.id);
    mark(job.id, true);
    change.mutate({ businessId, job, to, allowOverlap });
  };

  return {
    late: late.late,
    /** The job is open now: its own page says how it is. */
    dropLate: late.drop,
    /** The jobs whose new tech is being saved. */
    sending,
    question: shown,
    onGive: (job: Job, to: GiveTo) => {
      if (businessId === null || job.techId === to.id || onItsWay.current.has(job.id)) return;
      if (job.status === "on_the_way") {
        ask(businessId, { kind: "moving", job, to });
      } else send(job, to, false);
    },
    onSure: (question: GiveQuestion<Job>) =>
      send(question.job, question.to, question.kind === "busy"),
    onPickFree: (question: GiveQuestion<Job>, techId: string) => {
      if (question.kind !== "busy") return;
      const tech = question.free.techs.find(({ id }) => id === techId);
      if (tech) send(question.job, { id: tech.id, name: personName(tech.name) }, false);
    },
    onKeep: () => setAsked((all) => all.slice(1)),
  };
}

export type GiveJob<Job extends GiveableJob = GiveableJob> = ReturnType<typeof useGiveJob<Job>>;
