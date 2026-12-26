// The check of Mark paid over a list of jobs (B589): the invoice page's own.
import type { MarkPaid } from "../mark-paid";
import { PageCheck } from "./InvoiceParts";

export const MarkPaidCheck = ({ paid }: { paid: MarkPaid }) => (
  <PageCheck view={paid.state()} flow={paid} />
);
