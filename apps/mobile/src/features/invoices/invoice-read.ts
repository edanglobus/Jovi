// What the invoice page and card read (B563). A 403 or 404 is the answer null, never the query's error (see
// priced-read.ts). Spec: agent-os/specs/2026-12-26-0430-phone-invoices
import {
  type ApiClient,
  getJobDetail,
  type HeldInvoice,
  invoiceCalls,
  type JobDetail,
  versionsOf,
} from "@jovi/shared";
import { queryOptions } from "@tanstack/react-query";
import { FRESH, orNull, readEmail } from "../priced";

type Call = ApiClient["call"];
/** The person is in every key: another one on this phone must not see what the first one read. */
export type InvoiceIds = { userId: string; businessId: string; jobId: string };

/** Every read of one job's page starts with this key. */
export const pageKey = ({ userId, businessId, jobId }: InvoiceIds) =>
  ["invoice", userId, businessId, jobId] as const;

/** Other screens' reads that say what is unpaid: the Jobs list, whose feature can't be imported here. */
export const UNPAID_KEYS = [["jobsSearch"]] as const;

/** The page and the card read the same one: every version seen is read again with it. */
export const invoiceOptions = (call: Call, ids: InvoiceIds) =>
  queryOptions({
    queryKey: [...pageKey(ids), "held"],
    queryFn: ({ client, queryKey }): Promise<HeldInvoice | null> =>
      invoiceCalls({ call }, ids.businessId).readInvoice(
        ids.jobId,
        versionsOf(client.getQueryData<HeldInvoice | null>(queryKey)),
      ),
    ...FRESH,
  });

export const jobOptions = (call: Call, { jobId, ...ids }: InvoiceIds) =>
  queryOptions({
    queryKey: [...pageKey({ jobId, ...ids }), "job"],
    queryFn: (): Promise<JobDetail | null> =>
      call(getJobDetail, { params: { jobId }, query: { businessId: ids.businessId } }).then(
        (answer) => orNull(answer, ({ job }) => job),
      ),
    ...FRESH,
  });

export const emailOptions = (call: Call, ids: InvoiceIds, customerId: string) =>
  queryOptions({
    queryKey: [...pageKey(ids), "email", customerId],
    queryFn: () => readEmail(call, ids.businessId, customerId),
    ...FRESH,
  });
