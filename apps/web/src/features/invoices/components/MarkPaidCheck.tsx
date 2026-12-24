import type { MarkPaid } from "../hooks/use-mark-paid";
import { InvoiceCheckDialog } from "./InvoiceCheckDialog";

/** The invoice page's own check before an invoice is marked paid, for a page that lists jobs (B373). */
export function MarkPaidCheck({ check }: { check: MarkPaid["check"] }) {
  return check ? <InvoiceCheckDialog check={check} /> : null;
}
