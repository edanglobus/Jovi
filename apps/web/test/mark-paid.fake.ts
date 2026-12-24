// Mark paid on the Jobs page (B373): the check over the page, its choices, the page's news and the
// API's answers, on the page of jobs-page.fake.tsx. Never shipped.
// Assumed markup: the check is `role="alertdialog"` with "Confirm" and "Cancel" (`InvoiceCheckDialog`);
// the line over the table is in a live region: `role="status"`, `role="alert"` or `aria-live`.
import type { Invoice, JobsTableRow } from "@jovi/shared";
import { act } from "react";
import { invoice, PAID_AT } from "./invoice-page.fake";
import { api, named, press, rowOf, sentTo, words } from "./jobs-page.fake";

export const WAYS = ["Cash", "Card", "Check", "Zelle", "Venmo"];

export const check = () => document.querySelector<HTMLElement>('[role="alertdialog"]');
export const inCheck = (name: string) => {
  const panel = check();
  return panel ? (named(panel, name) as HTMLButtonElement | undefined) : undefined;
};
/** Picks "Cash" and the like, whether a radio, a label or a button. */
export async function pickWay(name: string) {
  const found = [
    ...(check()?.querySelectorAll<HTMLElement>('label, button, [role="radio"]') ?? []),
  ].find((one) => words(one) === name);
  await press(found);
}

/** What the live regions say. */
export const news = () =>
  [...document.querySelectorAll('[role="status"], [role="alert"], [aria-live]')]
    .map(words)
    .filter(Boolean)
    .join(" ");

/** Mark paid in the row of this customer. */
export const markPaidOf = (customer: string) =>
  named(rowOf(customer), `Mark paid for ${customer}`) as HTMLButtonElement | undefined;
/** Presses it as a keyboard does: it has the focus. */
export async function pressMarkPaid(customer: string) {
  const target = markPaidOf(customer);
  act(() => target?.focus());
  await press(target);
}
/** Mark paid, the way, Confirm. */
export async function markPaidBy(customer: string, way = "Cash") {
  await pressMarkPaid(customer);
  await pickWay(way);
  await press(inCheck("Confirm"));
}

/** The invoice of a row, as the API answers it. */
export const invoiceOf = (row: JobsTableRow, parts: Partial<Invoice> = {}): Invoice => {
  const { unpaidInvoice, businessId, id } = row;
  if (!unpaidInvoice) throw new Error("This row has no unpaid invoice");
  return invoice({ ...unpaidInvoice, businessId, jobId: id, ...parts });
};
export const paidInvoiceOf = (row: JobsTableRow) =>
  invoiceOf(row, { status: "paid", paidAt: PAID_AT, paymentMethod: "cash" });

export const pays = () => sentTo("payInvoice").map((one) => one.input);
export const payKeys = () =>
  pays().map((input) => (input as { idempotencyKey?: string }).idempotencyKey);
/** How often the list was asked. */
export const listReads = () => api.asked.length;

let online = true;
/** `navigator.onLine` and its event. Call with true in `afterEach`. */
export function setOnline(next: boolean) {
  online = next;
  Object.defineProperty(navigator, "onLine", { configurable: true, get: () => online });
  act(() => {
    window.dispatchEvent(new Event(next ? "online" : "offline"));
  });
}
