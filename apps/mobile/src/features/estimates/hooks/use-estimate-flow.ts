// The flow of one open estimate page (B485), with what the page last read. Rules in ../estimate-flow.ts.
import { estimateCalls, isJobOpen } from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api } from "../../auth";
import { createEstimateFlow, type EstimateFacts } from "../estimate-flow";
import { type EstimateIds, estimateOptions, pageKey } from "../estimate-read";
import type { ReadyPage } from "./use-estimate-page";

export function useEstimateFlow(
  ids: EstimateIds,
  { job, startRate, email }: ReadyPage,
  canDecide: boolean,
) {
  const client = useQueryClient();
  const facts: EstimateFacts = { jobOpen: isJobOpen(job.status), canDecide, email, startRate };
  const latest = useRef(facts);
  latest.current = facts;
  const { businessId, jobId } = ids;
  const [flow] = useState(() =>
    createEstimateFlow({
      calls: estimateCalls(api, businessId),
      client,
      jobId,
      query: estimateOptions(api.call, ids),
      pageKey: pageKey(ids),
      // Owner job, the tech's job page and the Jobs list show the job's price; their features can't be
      // imported here.
      pricedKeys: [["ownerJob", businessId, jobId], ["jobWork", businessId, jobId], ["jobsSearch"]],
      facts: () => latest.current,
      newKey: randomUUID,
    }),
  );
  useEffect(() => {
    flow.open();
    return flow.leave;
  }, [flow]);
  useSyncExternalStore(flow.subscribe, flow.state);
  return { flow, view: flow.view() };
}
