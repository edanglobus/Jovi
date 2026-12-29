// The words of the customers New job shows (B859): the latest ones, and those who fit what is typed.
// Spec: agent-os/specs/2026-12-27-1120-new-job-any-order
import { type CustomerListItem, customerListName, oneLine } from "@jovi/shared";
import { t } from "../../i18n";
import { phoneText } from "../ui";

/** "Maria Lopez", or their number when no name is saved. */
export const customerTitle = (customer: Pick<CustomerListItem, "name" | "company" | "phone">) =>
  customerListName(customer) ?? phoneText(customer.phone);

/** "202-555-0140 · 64 Elm Street · Rekey": tells two of one name apart. */
export const matchLine = ({ phone, lastAddress, lastJob }: CustomerListItem): string =>
  [phoneText(phone), lastAddress?.split(",")[0], lastJob?.jobType]
    .filter((part) => part)
    .join(t("newJob.match.between"));

/** The field of the form that a text in the one search belongs to (B908): a number, a street, else a name. */
export function fieldOfTyped(text: string): "phone" | "address" | "customerName" {
  if (/^[\d\s()+.-]*$/.test(text)) return "phone";
  return /^\s*\d/.test(text) && oneLine(text).includes(" ") ? "address" : "customerName";
}
