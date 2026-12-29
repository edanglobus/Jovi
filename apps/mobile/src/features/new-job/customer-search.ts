// The customers New job shows (B858): the latest ones as chips, and those who fit what is typed. Plain, so
// vitest can test it without the auth door. Rules: shared's new-job-customer.ts.
// Spec: agent-os/specs/2026-12-27-1120-new-job-any-order
import {
  type ApiClient,
  type CustomerAsk,
  type CustomerListItem,
  customerListName,
  LATEST_CUSTOMERS,
  searchCustomers,
  typedPhone,
  valueOrThrow,
} from "@jovi/shared";
import { t } from "../../i18n";

type Call = Pick<ApiClient, "call">;

export const latestCustomersOptions = (ask: {
  api: Call;
  businessId: string;
  canSeeCustomers: boolean;
}) => {
  const { api, businessId, canSeeCustomers } = ask;
  return {
    queryKey: ["newJob", "latestCustomers", businessId] as const,
    enabled: canSeeCustomers,
    queryFn: async () => {
      const body = { businessId, order: "last_job" as const, limit: LATEST_CUSTOMERS };
      return valueOrThrow(await api.call(searchCustomers, { body })).items;
    },
  };
};

/** Enough to say how many more fit both the digits and the name. */
const MATCHES_ASKED = 20;

/** `asked` null: too little typed, or a customer is known. The text goes in the body, never the URL. */
export const customerMatchesOptions = (ask: {
  api: Call;
  businessId: string;
  canSeeCustomers: boolean;
  asked: CustomerAsk | null;
}) => {
  const { api, businessId, canSeeCustomers, asked } = ask;
  return {
    queryKey: ["newJob", "customerMatches", businessId, asked?.q] as const,
    enabled: canSeeCustomers && asked !== null,
    // What was typed is a person's name or number: not kept after the form closes.
    gcTime: 0,
    queryFn: async () => {
      const body = {
        businessId,
        q: asked?.q ?? "",
        order: "last_job" as const,
        limit: MATCHES_ASKED,
      };
      return valueOrThrow(await api.call(searchCustomers, { body }));
    },
  };
};

/** "Maria Lopez", or their number when no name is saved. */
export const customerTitle = (customer: Pick<CustomerListItem, "name" | "company" | "phone">) =>
  customerListName(customer) ?? typedPhone(customer.phone);

/** The Phone field's text: the last 4 digits find a customer too, so four stay together, never "020-1". */
export const phoneFieldText = (text: string): string =>
  /^\d{3}-?\d$/.test(text) ? text.replace("-", "") : typedPhone(text);

/** "202-555-0140 · 64 Elm Street · Rekey": tells two of one name apart. */
export const matchLine = ({ phone, lastAddress, lastJob }: CustomerListItem): string =>
  [typedPhone(phone), lastAddress?.split(",")[0], lastJob?.jobType]
    .filter((part) => part)
    .join(t("newJob.match.between"));

/** The line of a row under the one search (B907): their number while a number is typed, else where they live. */
export const findLine = (
  { phone, lastAddress }: CustomerListItem,
  field: "phone" | "address" | "name",
): string => (field === "phone" ? typedPhone(phone) : (lastAddress ?? typedPhone(phone)));

/** Too little is typed to ask for who fits: the latest ones that do. */
export function latestThatFit(latest: readonly CustomerListItem[], typed: string) {
  const wanted = typed.trim().toLowerCase();
  const digits = typed.replace(/\D/g, "");
  if (wanted === "") return latest;
  return latest.filter(
    (one) =>
      `${customerTitle(one)} ${one.lastAddress ?? ""}`.toLowerCase().includes(wanted) ||
      (digits !== "" && typedPhone(one.phone).replace(/\D/g, "").includes(digits)),
  );
}
