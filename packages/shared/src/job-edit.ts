// What Edit job changes besides the type, time and length (B628): address, price, notes,
// Urgent and where they found us. Both
// apps ask it what to show, what is wrong and what to send. The API decides (`editJob`).
// Spec: agent-os/specs/2026-12-26-0300-edit-whole-job
import type { CallInput } from "./contract/client";
import type { editJob, JobDetail, LeadSource } from "./contract/jobs";
import { centsOfText } from "./money";

export interface JobEditExtras {
  /** null: the person may not see the customer, so the address and the notes are not theirs to edit. */
  address: string | null;
  /** The picked suggestion's; null once the address is typed. */
  placeId: string | null;
  notes: string | null;
  /** As typed, "130.50". */
  price: string;
  urgent: boolean;
  leadSource: LeadSource | null;
}

export type JobEditExtraProblems = {
  address?: "required";
  quotedPriceCents?: "priceInvalid";
};

const priceTyped = (cents: number | null): string =>
  cents === null ? "" : (cents / 100).toFixed(cents % 100 === 0 ? 0 : 2);

export const jobEditExtras = ({
  customer,
  quotedPriceCents,
  urgent,
  leadSource,
}: Pick<JobDetail, "customer" | "quotedPriceCents" | "urgent" | "leadSource">): JobEditExtras => ({
  address: customer?.address ?? null,
  placeId: null,
  notes: customer && (customer.notes ?? ""),
  price: priceTyped(quotedPriceCents),
  urgent,
  leadSource,
});

export function jobEditExtraProblems(extras: JobEditExtras): JobEditExtraProblems {
  return {
    ...(extras.address?.trim() === "" && { address: "required" as const }),
    ...(centsOfText(extras.price) === undefined && { quotedPriceCents: "priceInvalid" as const }),
  };
}

type Changes = Pick<
  CallInput<typeof editJob>["body"],
  "address" | "placeId" | "quotedPriceCents" | "urgent" | "notes" | "leadSource"
>;

/** Only what differs from the saved job. Ask `jobEditExtraProblems` first. */
export function jobEditExtraChanges(
  job: Parameters<typeof jobEditExtras>[0],
  extras: JobEditExtras,
): Changes {
  const saved = jobEditExtras(job);
  const address = extras.address?.trim();
  // A pick counts with the same words too: the saved address may have no place yet.
  const addressChanged = address !== saved.address || extras.placeId !== null;
  const notes = extras.notes?.trim();
  const cents = centsOfText(extras.price);
  return {
    ...(address !== undefined && addressChanged && { address }),
    ...(extras.placeId !== null && { placeId: extras.placeId }),
    ...(cents !== undefined && cents !== job.quotedPriceCents && { quotedPriceCents: cents }),
    ...(extras.urgent !== job.urgent && { urgent: extras.urgent }),
    ...(extras.leadSource !== job.leadSource && { leadSource: extras.leadSource }),
    ...(notes !== undefined && notes !== (saved.notes ?? "") && { notes: notes || null }),
  };
}
