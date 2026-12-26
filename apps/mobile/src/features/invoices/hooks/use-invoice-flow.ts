// The flow of one open invoice page (B563), with what the page last read. Rules in ../invoice-flow.ts.
import { invoiceCalls } from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api } from "../../auth";
import { shareDeviceNow } from "../../shell";
import { createInvoiceFlow, type InvoiceFacts } from "../invoice-flow";
import { type InvoiceIds, invoiceOptions, jobOptions, pageKey } from "../invoice-read";

export function useInvoiceFlow(ids: InvoiceIds, facts: InvoiceFacts) {
  const client = useQueryClient();
  const latest = useRef(facts);
  latest.current = facts;
  const [flow] = useState(() =>
    createInvoiceFlow({
      calls: invoiceCalls(api, ids.businessId),
      client,
      jobId: ids.jobId,
      query: invoiceOptions(api.call, ids),
      jobQuery: jobOptions(api.call, ids),
      pageKey: pageKey(ids),
      // The Jobs list's unpaid jobs; its feature can't be imported here.
      otherKeys: [["jobsSearch"]],
      facts: () => latest.current,
      newKey: randomUUID,
      shareDevice: shareDeviceNow,
    }),
  );
  useEffect(() => {
    flow.open();
    return flow.leave;
  }, [flow]);
  useSyncExternalStore(flow.subscribe, flow.state);
  return { flow, view: flow.view() };
}
