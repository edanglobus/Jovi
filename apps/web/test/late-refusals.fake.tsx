// A cancel and a Resend whose answer comes late (B587), on top of jobs-page.fake.tsx. Never shipped.
// Assumed markup: the page's line is a `role="alert"` in the page; "Cancel this job?" is a check over the
// panel; Resend to has a checkbox per tech.
import type { JobDetail, JobsTableRow } from "@jovi/shared";
import { act, type ReactElement } from "react";
import {
  api,
  checkOf,
  DANI,
  detailOf,
  dialog,
  failed,
  freeTechs,
  host,
  inDialog,
  job,
  kevin,
  later,
  named,
  OWNER,
  ok,
  open,
  openButton,
  page,
  press,
  rowOf,
  settle,
  words,
} from "./jobs-page.fake";
import { refused } from "./late-edit.fake";

export const EDITOR = [...OWNER, "job.create", "job.cancel"];

type Named = { jobType: { name: string }; number: number };
// The number is built, never written, so the raw color check skips it.
const nameOf = (row: Named) => `${row.jobType.name} · #${row.number}`;

/** What the page itself says in its red lines, never the panel's. */
export const pageLine = () => [...host.querySelectorAll('[role="alert"]')].map(words).join(" ");
export const title = () => words(dialog()?.querySelector("h2"));

const CHECK = "Cancel this job?";
export const cancelCheck = () => checkOf(CHECK);
export const inCheck = (name: string) => {
  const check = cancelCheck();
  return check ? named(check, name) : undefined;
};
const reasonField = () =>
  cancelCheck()?.querySelector<HTMLInputElement>('input[placeholder="Type a short reason"]');
export const typedReason = () => reasonField()?.value;
/** In the check: Other, with this reason. */
export async function typeReason(text: string) {
  const other = [...(cancelCheck()?.querySelectorAll<HTMLElement>('[role="radio"]') ?? [])].find(
    (one) => words(one.closest("label") ?? one) === "Other",
  );
  await press(other);
  const field = reasonField();
  if (!field) throw new Error("No field for the reason");
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  act(() => {
    setValue?.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
}

const boxOf = (name: string) =>
  [...(dialog()?.querySelectorAll("label") ?? [])]
    .find((one) => words(one).startsWith(name))
    ?.querySelector<HTMLInputElement>('input[type="checkbox"]');
export const isPicked = (name: string) => boxOf(name)?.checked;
export const pickTech = (name: string) => press(boxOf(name));

/** Dani holds the offer, sent 10 minutes ago. */
export const OFFER: Partial<JobDetail> = {
  openOffers: [{ techId: DANI, techName: "Dani", sentAt: "2026-12-22T20:00:00.000Z" }],
};
/** The 400 that says the first picked tech can't get offers. */
export const techRefused = () => {
  const answer = refused(400, "validation_failed", "Not a tech who can accept");
  const details = [{ path: "techIds.0", message: "Not a tech who can accept" }];
  return { ...answer, error: { ...answer.error, details } };
};

/** One of the two calls, as the person sends it from the open job. */
export type LateCall = {
  route: "cancelJob" | "sendOffers";
  /** The job it is sent for, and another one in the list. */
  row: () => JobsTableRow;
  other: () => JobsTableRow;
  /** What the API answers when it works. */
  works: () => unknown;
  /** The button that sends it, in its open check or list. */
  sendButton: () => HTMLElement | undefined;
  /** The start of every title it has. */
  failed: string;
  line: (row: Named) => string;
  /** The words of a 409 for it. */
  refusal: { code: string; reason: string };
  send: () => Promise<void>;
  /** From its own check or list back to the job. */
  leave: () => Promise<void>;
};

const cancel: LateCall = {
  route: "cancelJob",
  row: () => job(),
  other: () => kevin(),
  works: () => ok({ job: {}, techNotified: false }),
  sendButton: () => inCheck("Cancel job"),
  failed: "Couldn't cancel",
  line: (row) => `Couldn't cancel ${nameOf(row)}`,
  refusal: {
    code: "illegal_status_change",
    reason: "This job is already done, so it can't be canceled.",
  },
  send: async () => {
    await press(inDialog("Cancel job"));
    await press(inCheck("Cancel job"));
  },
  leave: () => press(inCheck("Keep job")),
};
const resend: LateCall = {
  route: "sendOffers",
  row: () => kevin({ status: "offered" }),
  other: () => job({ status: "offered" }),
  works: () => ok({ job: {}, offers: [] }),
  sendButton: () => inDialog("Resend to 1") ?? inDialog("Sending"),
  failed: "Couldn't resend",
  line: (row) => `Couldn't resend ${nameOf(row)}`,
  refusal: { code: "job_not_open", reason: "This job was already taken" },
  send: async () => {
    await press(inDialog("Resend"));
    await pickTech("Dani");
    await press(inDialog("Resend to 1") ?? inDialog("Sending"));
  },
  leave: () => press(inDialog("Cancel")),
};
export const calls = { cancel, resend };
export const bothCalls: [string, LateCall][] = [
  ["cancel", cancel],
  ["Resend", resend],
];
export const refusalOf = (call: LateCall) => refused(409, call.refusal.code);

export const openRow = (row: JobsTableRow) => press(openButton(rowOf(row.customerName ?? "")));
/** Back to the job, then its panel closed. */
export async function closePanel(call: LateCall) {
  await call.leave();
  await press(inDialog("Close"));
}

/** `getJobDetail` for these rows; an offered one has Dani's offer. */
export const detailsWithOffers =
  (rows: JobsTableRow[]) =>
  ({ params }: Record<string, Record<string, unknown>>) => {
    const row = rows.find((one) => one.id === params?.jobId);
    if (!row) return failed("not_found");
    return { ok: true, value: { job: detailOf(row, row.status === "offered" ? OFFER : {}) } };
  };

/** The Jobs page with the call on its way from its job's panel; `answer` lets it land. */
export async function onItsWay(node: ReactElement, call: LateCall) {
  const row = call.row();
  const other = call.other();
  const sent = later();
  api.table = () => page([row, other]);
  api.answers.getJobDetail = detailsWithOffers([row, other]);
  api.answers.getFreeTechs = freeTechs;
  api.answers[call.route] = () => sent.promise;
  await open(node);
  await openRow(row);
  await call.send();
  return {
    row,
    other,
    line: call.line(row),
    answer: async (result: unknown) => {
      sent.answer(result);
      await settle();
    },
  };
}
/** The same, answered after its panel closed. */
export async function refusedLate(
  node: ReactElement,
  call: LateCall,
  result: unknown = refusalOf(call),
) {
  const sent = await onItsWay(node, call);
  await closePanel(call);
  await sent.answer(result);
  return sent;
}
