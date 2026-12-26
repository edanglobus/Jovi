// Door of the invoices feature (B563): the page of a job's invoice and its card on Owner job and Past job.
// The parts are required on first render, so a feature tested in node can import this door. It never
// imports a job page: they import it.
import { type ComponentProps, createElement } from "react";
import type * as Card from "./components/InvoiceCard";
import type * as Screen from "./screens/InvoiceScreen";

export { invoiceRoute } from "./routes";

export function InvoiceCard(props: ComponentProps<typeof Card.InvoiceCard>) {
  const { InvoiceCard: card } = require("./components/InvoiceCard") as typeof Card;
  return createElement(card, props);
}

export function InvoiceScreen(props: ComponentProps<typeof Screen.InvoiceScreen>) {
  const { InvoiceScreen: screen } = require("./screens/InvoiceScreen") as typeof Screen;
  return createElement(screen, props);
}
