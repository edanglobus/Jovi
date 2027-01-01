// Door of the invoices feature (B563): the page of a job's invoice, its card on Owner job and Past job,
// and the check of Mark paid on a list (B670).
// The parts are required on first render, so a feature tested in node can import this door. It never
// imports a job page: they import it.
import { type ComponentProps, createElement } from "react";
import type * as Card from "./components/InvoiceCard";
import type * as Check from "./components/MarkPaidCheck";
import type * as Screen from "./screens/InvoiceScreen";

export type { PaidNote } from "./components/MarkPaidCheck";
export { invoiceRoute } from "./routes";

export function InvoiceCard(props: ComponentProps<typeof Card.InvoiceCard>) {
  const { InvoiceCard: card } = require("./components/InvoiceCard") as typeof Card;
  return createElement(card, props);
}

export function InvoiceButton(props: ComponentProps<typeof Card.InvoiceButton>) {
  const { InvoiceButton: button } = require("./components/InvoiceCard") as typeof Card;
  return createElement(button, props);
}

export function MarkPaidCheck(props: Check.MarkPaidCheckProps) {
  const { MarkPaidCheck: check } = require("./components/MarkPaidCheck") as typeof Check;
  return createElement(check, props);
}

export function InvoiceScreen(props: ComponentProps<typeof Screen.InvoiceScreen>) {
  const { InvoiceScreen: screen } = require("./screens/InvoiceScreen") as typeof Screen;
  return createElement(screen, props);
}
