// The Edit customer form both apps use (B507, B620), moved from the phone: what the fields start with,
// what is sent, and what an answer means. Each app has its own words for the problems.
// Spec: agent-os/specs/2026-12-25-2300-clients-companies-properties

import { mayHaveWorked } from "./auth/delete-account-steps";
import { usPhoneText } from "./auth/login";
import { isGoneCode } from "./contract/api-failure";
import type { ApiClient } from "./contract/client";
import {
  type CustomerCard,
  type CustomerProperty,
  type EditCustomer,
  editCustomer,
} from "./contract/customers";
import { oneLine } from "./control-characters";

export type PropertyForm = { label: string; address: string };

/** The fields by the contract's names, so a problem's path is its field. */
export interface CustomerEditForm {
  name: string;
  company: string;
  phone: string;
  email: string;
  lastAddress: string;
  properties: PropertyForm[];
}
export type CustomerTextField = Exclude<keyof CustomerEditForm, "properties">;
/** A property's field stands under its place in the form. */
export type CustomerEditPath =
  | CustomerTextField
  | "properties"
  | `properties.${number}.${keyof PropertyForm}`;
export type CustomerEditProblem = "invalid" | "phoneInvalid" | "emailInvalid" | "addressMissing";
export type CustomerEditProblems = Partial<Record<CustomerEditPath, CustomerEditProblem>>;

const TEXT_FIELDS = ["name", "company", "phone", "email", "lastAddress"] as const;
export const EMPTY_PROPERTY: PropertyForm = { label: "", address: "" };

export const customerEditForm = (customer: CustomerCard): CustomerEditForm => ({
  name: customer.name ?? "",
  company: customer.company ?? "",
  phone: usPhoneText(customer.phone),
  email: customer.email ?? "",
  lastAddress: customer.lastAddress ?? "",
  properties: customer.properties.map(({ label, address }) => ({ label: label ?? "", address })),
});

const isBlank = (text: string) => oneLine(text) === "";
const problemOf = (field: CustomerTextField): CustomerEditProblem =>
  field === "phone" ? "phoneInvalid" : field === "email" ? "emailInvalid" : "invalid";

/** The typed properties by their place in the form. A row with nothing typed is no property. */
const typedProperties = (rows: readonly PropertyForm[]) =>
  rows
    .map((row, at) => ({ ...row, at }))
    .filter(({ label, address }) => !isBlank(label) || !isBlank(address));

type AnyProperty = { label: string | null; address: string };
const sameProperties = (one: readonly AnyProperty[], other: readonly AnyProperty[]) =>
  one.length === other.length &&
  one.every(({ label, address }, at) => {
    const saved = other[at];
    return label === saved?.label && address === saved.address;
  });

export type CustomerEditField = CustomerTextField | "properties";
export type CustomerEditAsk =
  | { kind: "none" }
  | { kind: "problems"; problems: CustomerEditProblems }
  | { kind: "send"; body: EditCustomer };

/** The fields that differ from the form as it opened, as the contract takes them. */
function touchedFields(
  start: CustomerEditForm,
  form: CustomerEditForm,
  unsure: ReadonlySet<CustomerEditField>,
): Partial<Record<CustomerEditField, unknown>> {
  const touched: Partial<Record<CustomerEditField, unknown>> = {};
  for (const field of TEXT_FIELDS) {
    if (form[field] === start[field] && !unsure.has(field)) continue;
    // Empty is "clear it", but for the phone: the contract refuses an empty one.
    touched[field] = isBlank(form[field]) && field !== "phone" ? null : form[field];
  }
  if (unsure.has("properties") || !sameProperties(form.properties, start.properties)) {
    touched.properties = typedProperties(form.properties).map(({ label, address }) => ({
      label: isBlank(label) ? null : label,
      address,
    }));
  }
  return touched;
}

/** Where a problem of the body shows in the form. */
function pathInForm(path: readonly PropertyKey[], rows: readonly { at: number }[]) {
  const [field, row, part] = path;
  if (field !== "properties") {
    return { path: field as CustomerTextField, problem: problemOf(field as CustomerTextField) };
  }
  const at = rows[Number(row)]?.at;
  return at === undefined
    ? { path: "properties" as const, problem: "invalid" as const }
    : {
        path: `properties.${at}.${part === "label" ? "label" : "address"}` as const,
        problem: "invalid" as const,
      };
}

/**
 * What Save sends: only what differs from the customer the form opened with. A field nobody touched
 * is not checked, so an old value the rules of today refuse does not block the others. What an earlier
 * Save sent with no clear answer (`unsure`) goes again, also as the old value: it may be saved.
 */
export function customerEditAsk(
  customer: CustomerCard,
  form: CustomerEditForm,
  unsure: ReadonlySet<CustomerEditField>,
): CustomerEditAsk {
  const touched = touchedFields(customerEditForm(customer), form, unsure);
  const fields = Object.keys(touched) as CustomerEditField[];
  if (fields.length === 0) return { kind: "none" };
  const { businessId } = customer;
  const read = editCustomer.body.safeParse({ businessId, ...touched });
  if (!read.success) {
    const rows = typedProperties(form.properties);
    const problems: CustomerEditProblems = {};
    for (const issue of read.error.issues) {
      const { path, problem } = pathInForm(issue.path, rows);
      const row = rows[Number(issue.path[1])];
      problems[path] ??=
        path.endsWith(".address") && row && isBlank(row.address) ? "addressMissing" : problem;
    }
    return { kind: "problems", problems };
  }
  const { data } = read;
  // Read by the contract, "MARIA@Example.com" is the saved email again.
  const isChanged = (field: CustomerEditField) =>
    unsure.has(field) ||
    (field === "properties"
      ? !sameProperties(data.properties ?? [], customer.properties)
      : data[field] !== customer[field]);
  const changes = fields.filter(isChanged).map((field) => [field, data[field]]);
  if (changes.length === 0) return { kind: "none" };
  return { kind: "send", body: { businessId, ...Object.fromEntries(changes) } };
}

export type CustomerEditOutcome =
  | { kind: "saved"; customer: CustomerCard }
  /** Gone, or no longer theirs to change. */
  | { kind: "refused" }
  | { kind: "phone_taken" }
  /** `unsure`: what may have been saved all the same. */
  | { kind: "failed"; isOffline: boolean; unsure: CustomerEditField[] };

export async function sendCustomerEdit(
  call: ApiClient["call"],
  customerId: string,
  body: EditCustomer,
): Promise<CustomerEditOutcome> {
  const answer = await call(editCustomer, { params: { customerId }, body });
  if (answer.ok) return { kind: "saved", customer: answer.value.customer };
  const { code } = answer.error;
  if (isGoneCode(code)) return { kind: "refused" };
  if (code === "customer_phone_taken") return { kind: "phone_taken" };
  const fields = [...TEXT_FIELDS, "properties"] as const;
  return {
    kind: "failed",
    isOffline: code === "service_unavailable",
    unsure: mayHaveWorked(answer) ? fields.filter((field) => field in body) : [],
  };
}

/** Under the New job address: this many of a customer's properties at once. */
const PROPERTY_CHOICES = 5;
const lower = (text: string) => oneLine(text).toLowerCase();

/**
 * A known customer's properties to pick a new job's address from: all of them while the address is
 * empty or their last one, else those with the typed words. None once one is picked.
 */
export function propertyChoices(
  typed: string,
  customer: Pick<CustomerCard, "lastAddress" | "properties"> | null,
): CustomerProperty[] {
  if (!customer) return [];
  const { properties, lastAddress } = customer;
  const wanted = lower(typed);
  const isUntouched = wanted === "" || typed === lastAddress;
  if (!isUntouched && properties.some(({ address }) => lower(address) === wanted)) return [];
  return properties
    .filter(({ address }) => lower(address) !== wanted)
    .filter(
      ({ label, address }) =>
        isUntouched || lower(address).includes(wanted) || lower(label ?? "").includes(wanted),
    )
    .slice(0, PROPERTY_CHOICES);
}

/** "Maria Lopez · Lopez Homes", or the one they have; null when they have none. */
export const customerListName = ({
  name,
  company,
}: Pick<CustomerCard, "name" | "company">): string | null =>
  [name, company].filter((part) => part !== null).join(" · ") || null;
