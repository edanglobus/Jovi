// Test helpers for closing a job in the web side panel (B321), on top of jobs-page.fake.tsx.
// Every fake answer is parsed by its route's contract schema, so a fake can't drift.
//
// Assumed markup (the red step; change here if the form is built another way):
// - the form is the panel itself: a header button "Omar Haddad #<n>" is the Back link
// - "Customer paid" labels an input; methods and who has the money are radios
// - the Parts and Photo rows are a title with its button (Add, Edit, Change, Remove) beside it
// - a part: "Add a part", inputs "Part name" and "One cost Dani", a radio with the tech's name in it
//   for "the tech paid" (the business is picked at the start), "Add to this job"; then "One more",
//   "One less" and "Remove" on its line (the phone's words)
// - the footer has "Cancel" and "Close job ..."
import {
  closeJob,
  finishAttachmentUpload,
  type JobClose,
  type JobDetail,
  type JobsTableRow,
  listMyBusinesses,
  previewJobClose,
  startAttachmentUpload,
} from "@jovi/shared";
import { act, type ReactElement } from "react";
import {
  A,
  api,
  B,
  detailsOf,
  dialog,
  job,
  named,
  OWNER,
  ok,
  openButton,
  openFresh,
  page,
  press,
  rowOf,
  settle,
  words,
} from "./jobs-page.fake";

type Input = Record<string, Record<string, unknown>>;

export const CLOSER = [
  ...OWNER,
  "job.create",
  "job.cancel",
  "job.close",
  "job.change_amount_after_close",
];
export const ME = "0193b6a0-7c00-7000-8000-0000000000a9";

export const omar = (parts: Partial<JobsTableRow> = {}) =>
  job({ status: "arrived", techName: "Dani", ...parts });

/** Numbers that don't add up on purpose: they must show as sent, never the app's own sum. */
export const split = (parts: Record<string, unknown> = {}) =>
  previewJobClose.response.schema.parse({
    preview: {
      amountCents: 13_000,
      partsCents: 1_200,
      techPartsCents: 1_200,
      paidTo: "tech",
      techPercent: 35,
      techCutCents: 4_131,
      techShareCents: 5_331,
      businessShareCents: 7_611,
      balanceChangeCents: -7_611,
      ...parts,
    },
  });

export function closed(input: Input) {
  const body = input.body ?? {};
  const money: JobClose["money"] = {
    amountCents: Number(body.amountCents),
    parts: (body.parts ?? []) as NonNullable<JobClose["money"]>["parts"],
    partsCents: 0,
    paymentMethod: (body.paymentMethod ?? "cash") as "cash",
    paidTo: (body.paidTo ?? "tech") as "tech",
    techPercent: 35,
    techShareCents: 5_331,
    businessShareCents: 7_611,
    balanceChangeCents: -7_611,
  };
  return ok(
    closeJob.response.schema.parse({
      job: {
        id: input.params?.jobId,
        number: 1001,
        businessId: body.businessId,
        customerId: "0193b6a0-7c00-7000-8000-0000000000c1",
        jobTypeId: "0193b6a0-7c00-7000-8000-0000000000e1",
        status: "done",
        techId: "0193b6a0-7c00-7000-8000-0000000000a2",
        address: "5 Hill Dr",
        scheduledAt: null,
        urgent: false,
        quotedPriceCents: 13_000,
        leadSource: null,
        notes: null,
        customFields: {},
        createdAt: "2026-12-22T19:48:00.000Z",
        stuck: false,
        durationMinutes: 60,
      },
      close: {
        result: "done",
        closedAt: "2026-12-22T20:10:00.000Z",
        closedBy: ME,
        cancelReason: null,
        money,
      },
    }),
  );
}

export const uploadStarted = (input: Input) =>
  ok(
    startAttachmentUpload.response.schema.parse({
      attachmentId: input.body?.id,
      upload: {
        url: "https://storage.example.invalid/upload/a",
        method: "PUT",
        expiresAt: "2026-12-22T21:00:00.000Z",
      },
    }),
  );

export const uploadFinished = (input: Input) =>
  ok(
    finishAttachmentUpload.response.schema.parse({
      attachment: {
        id: input.params?.attachmentId,
        businessId: input.body?.businessId,
        jobId: "0193b6a0-7c00-7000-8000-000000000001",
        kind: "photo",
        mimeType: "image/jpeg",
        sizeBytes: 4,
        sha256: "0".repeat(64),
        uploadedBy: ME,
        createdAt: "2026-12-22T20:10:00.000Z",
      },
    }),
  );

/** The answers a close needs; call after `setUp`. */
export function closeAnswers() {
  api.answers.listMyBusinesses = () =>
    ok(
      listMyBusinesses.response.schema.parse({
        businesses: [
          { id: A, name: "Bright Home", owner: true, features: [] },
          { id: B, name: "Other Co", owner: true, features: [] },
        ],
      }),
    );
  api.answers.previewJobClose = () => ok(split());
  api.answers.closeJob = closed;
  api.answers.startAttachmentUpload = uploadStarted;
  api.answers.finishAttachmentUpload = uploadFinished;
  api.answers.getJobClosePhoto = () => ok({ photo: null });
}

export async function openJob(
  node: ReactElement,
  row: JobsTableRow,
  parts: Partial<JobDetail> = {},
  more: JobsTableRow[] = [],
) {
  const all = [row, ...more];
  api.table = () => page(all);
  api.answers.getJobDetail = detailsOf(all, parts);
  await openFresh(node);
  await press(openButton(rowOf(row.customerName ?? row.jobType.name)));
  return row;
}

const all = <T extends Element = HTMLElement>(selector: string) => [
  ...(dialog()?.querySelectorAll<T & HTMLElement>(selector) ?? []),
];
export const panel = () => words(dialog());
export const inPanel = (name: string) => {
  const open = dialog();
  return open ? named(open, name) : undefined;
};
export const startClose = () => press(inPanel("Close the job"));
export const closeButton = () =>
  all<HTMLButtonElement>("button").find((one) => /^(Close job|Closing$)/.test(words(one)));
export const backLink = () => all("button").find((one) => / #\d+$/.test(words(one)));
export const isOff = (one: Element | null | undefined) => {
  if (!one) throw new Error("Nothing there to be off");
  return (
    (one as HTMLButtonElement).disabled === true ||
    one.getAttribute("aria-disabled") === "true" ||
    one.closest("fieldset:disabled") !== null
  );
};

/** What one part cost: named after who paid for it. */
export const COST = /^One cost /;

export const field = (label: string | RegExp) => {
  const found = all<HTMLLabelElement>("label").find((one) =>
    typeof label === "string" ? words(one) === label : label.test(words(one)),
  );
  if (!found) return undefined;
  const input = found.htmlFor
    ? document.getElementById(found.htmlFor)
    : found.querySelector("input");
  return (input ?? undefined) as HTMLInputElement | undefined;
};

/** Types without waiting, so a test can count the 300 ms itself. */
export function typeInto(label: string | RegExp, text: string) {
  const input = field(label);
  if (!input) throw new Error(`No field "${label}"`);
  // The note for next time is a textarea, which has a setter of its own.
  const { prototype } = input.tagName === "TEXTAREA" ? HTMLTextAreaElement : HTMLInputElement;
  const setValue = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
  act(() => {
    setValue?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
export const fill = async (label: string | RegExp, text: string) => {
  typeInto(label, text);
  await settle();
};

export const radios = () => all('[role="radio"]');
export const radioNames = () => radios().map(words);
export const radio = (name: string) => radios().find((one) => words(one) === name);
export const picked = () =>
  radios()
    .filter((one) => one.getAttribute("aria-checked") === "true")
    .map(words);
export const pick = (name: string) => press(radio(name));

/** The button beside a row's title ("Edit" of the parts, "Add" of the photo). */
export function rowButton(title: RegExp, name?: string) {
  let at = all("*").find((one) =>
    [...one.childNodes].some(
      (child) => child.nodeType === Node.TEXT_NODE && title.test(child.textContent?.trim() ?? ""),
    ),
  );
  while (at && at !== dialog()) {
    const buttons = [...at.querySelectorAll("button")];
    const found = name ? buttons.find((one) => words(one) === name) : buttons[0];
    if (found) return found;
    at = at.parentElement ?? undefined;
  }
  return undefined;
}
export const PARTS_ROW = /^Parts( .+ paid for)?$/;
export const openParts = async () => {
  if (!inPanel("Add a part")) await press(rowButton(PARTS_ROW));
};

export async function addPart(
  name: string,
  price: string,
  count = 1,
  paidBy: "tech" | "business" = "business",
) {
  await openParts();
  await press(inPanel("Add a part"));
  await fill("Part name", name);
  await fill(COST, price);
  if (paidBy === "tech") {
    await press(radios().findLast((one) => /Dani/.test(words(one)) && !/has it/.test(words(one))));
  }
  await press(inPanel("Add to this job"));
  for (let i = 1; i < count; i += 1) await press(lastNamed("One more"));
}

export const lastNamed = (name: string) =>
  all<HTMLButtonElement>("button").findLast(
    (one) => words(one) === name || one.getAttribute("aria-label")?.startsWith(name),
  );
