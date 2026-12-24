// The Edit sheet's rules (B507): what the fields start with, what is sent, and what an answer means.
// Spec: agent-os/specs/2026-12-24-0400-phone-customers-v4
import {
  type ApiClient,
  type CustomerCard,
  type EditCustomer,
  editCustomer,
  isGoneCode,
  mayHaveWorked,
} from "@jovi/shared";
import { t } from "../../i18n";
import { phoneText } from "./customers";

/** The fields by the contract's names, so a problem's path is its field. */
export interface EditForm {
  name: string;
  phone: string;
  email: string;
  lastAddress: string;
}
export type EditField = keyof EditForm;
export type EditProblems = Partial<Record<EditField, string>>;

export const editFormOf = ({ name, phone, email, lastAddress }: CustomerCard): EditForm => ({
  name: name ?? "",
  phone: phoneText(phone),
  email: email ?? "",
  lastAddress: lastAddress ?? "",
});

const FIELDS = ["name", "phone", "email", "lastAddress"] as const;

const PROBLEMS = {
  name: "customers.edit.invalid",
  phone: "customers.edit.phoneInvalid",
  email: "newJob.problem.emailInvalid",
  lastAddress: "customers.edit.invalid",
} as const;

export type EditAsk =
  | { kind: "none" }
  | { kind: "problems"; problems: EditProblems }
  | { kind: "send"; body: EditCustomer };

/**
 * What Save sends: only what differs from the customer the sheet opened with. A field nobody touched
 * is not checked, so an old value the rules of today refuse does not block the others. What an earlier
 * Save sent with no clear answer (`unsure`) goes again, also as the old value: it may be saved.
 */
export function editAsk(
  customer: CustomerCard,
  form: EditForm,
  unsure: ReadonlySet<EditField>,
): EditAsk {
  const start = editFormOf(customer);
  const touched = FIELDS.filter((field) => form[field] !== start[field] || unsure.has(field));
  if (touched.length === 0) return { kind: "none" };
  // Empty is "clear it", but for the phone: the contract refuses an empty one.
  const typed = touched.map((field) => [
    field,
    form[field].trim() === "" && field !== "phone" ? null : form[field],
  ]);
  const { businessId } = customer;
  const read = editCustomer.body.safeParse({ businessId, ...Object.fromEntries(typed) });
  if (!read.success) {
    const wrong = new Set(read.error.issues.map((issue) => issue.path[0]));
    const problems = touched
      .filter((field) => wrong.has(field))
      .map((field) => [field, t(PROBLEMS[field])]);
    return { kind: "problems", problems: Object.fromEntries(problems) };
  }
  // Read by the contract, "MARIA@Example.com" is the saved email again.
  const changes = touched
    .filter((field) => read.data[field] !== customer[field] || unsure.has(field))
    .map((field) => [field, read.data[field]]);
  if (changes.length === 0) return { kind: "none" };
  return { kind: "send", body: { businessId, ...Object.fromEntries(changes) } };
}

export type EditOutcome =
  | { kind: "saved"; customer: CustomerCard }
  | { kind: "refused" }
  | { kind: "problems"; problems: EditProblems }
  | { kind: "failed"; text: string; unsure: EditField[] };

export async function sendEdit(
  call: ApiClient["call"],
  customerId: string,
  body: EditCustomer,
): Promise<EditOutcome> {
  const answer = await call(editCustomer, { params: { customerId }, body });
  if (answer.ok) return { kind: "saved", customer: answer.value.customer };
  const { code } = answer.error;
  if (isGoneCode(code)) return { kind: "refused" };
  if (code === "customer_phone_taken") {
    return { kind: "problems", problems: { phone: t("customers.edit.phoneTaken") } };
  }
  const isOffline = code === "service_unavailable";
  return {
    kind: "failed",
    text: t(isOffline ? "customers.edit.offline" : "customers.edit.failed"),
    unsure: mayHaveWorked(answer) ? FIELDS.filter((field) => field in body) : [],
  };
}
