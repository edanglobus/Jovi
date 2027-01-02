// A closed job's money for the people of the business, in both apps (B1010, B1011): first what the customer paid,
// line by line as on the receipt, then the real cost of the parts and who keeps what. Every number is the API's.
// Spec: agent-os/specs/2027-01-02-0230-service-fee-and-part-prices
import { customerLineRows } from "./close-job";
import type { JobMoney, PaymentMethod } from "./contract/jobs";
import { dayMoneyText } from "./day-card";
import { firstNameOf } from "./first-name";
import type { JobPageT } from "./job-page";
import { type Cents, formatMoney } from "./money";
import type { OpenMoneyRow } from "./open-job-money";
import { taxPercentText } from "./priced-form";

const money = (cents: number) => formatMoney(cents as Cents);

const METHODS = {
  cash: "jobPage.paid.cash",
  card: "jobPage.paid.card",
  check: "jobPage.paid.check",
  zelle: "jobPage.paid.zelle",
  venmo: "jobPage.paid.venmo",
} as const satisfies Record<PaymentMethod, string>;

export interface ClosedJobMoney {
  /** What the customer's receipt says. */
  paid: OpenMoneyRow[];
  /** Never on anything the customer gets. */
  split: OpenMoneyRow[];
  /** What the parts made over their cost; null: nothing. */
  note: string | null;
}

/** An owner did the job, or the tech's percent is 0. */
const isAllYours = ({ techPercent, techCutCents }: JobMoney) =>
  techPercent === 0 && techCutCents === 0;

function splitRows(m: JobMoney, t: JobPageT): OpenMoneyRow[] {
  const tech = firstNameOf(m.techName);
  const percent = m.techPercent;
  const payers = { tech: tech ?? t("jobPage.split.theTech"), business: m.businessName };
  const costs = (m.parts ?? [])
    .filter(({ costCents }) => costCents > 0)
    .map(({ name, costCents, paidBy }, at) => ({
      key: `cost ${at}`,
      label: t("jobPage.split.cost", { part: name, name: payers[paidBy] }),
      value: money(-costCents),
    }));
  const share = {
    key: "tech",
    label: tech
      ? t("jobPage.split.share", { name: tech, percent })
      : t("jobPage.split.techShare", { percent }),
    value: money(m.techCutCents),
  };
  const tax = m.taxCents ?? 0;
  const yours = isAllYours(m)
    ? t(tax === 0 ? "jobPage.split.keep" : "jobPage.split.keepAndTax")
    : t(tax === 0 ? "jobPage.split.yours" : "jobPage.split.yoursAndTax", {
        percent: m.businessPercent,
      });
  return [
    ...costs,
    ...(isAllYours(m) ? [] : [share]),
    // The tax is in the business's side: it keeps it, or hands it over.
    { key: "yours", label: yours, value: money(m.businessCutCents + tax), isTotal: true },
  ];
}

function aboveCost(m: JobMoney, t: JobPageT): string | null {
  const cents = m.partsAboveCostCents ?? 0;
  if (cents === 0) return null;
  const sold = (m.parts ?? []).filter(({ customerCents }) => customerCents);
  const amount = dayMoneyText(Math.abs(cents));
  const only = sold.length === 1 ? sold[0] : undefined;
  const way = cents > 0 ? "more" : "less";
  const said = only
    ? t(`jobPage.split.${way}`, { part: only.name, amount })
    : t(`jobPage.split.${way}All`, { amount });
  return isAllYours(m) ? said : t("jobPage.split.splitToo", { said });
}

/** Null: no fee and no part price, so each app says it as before. */
export function closedJobMoney(
  m: JobMoney,
  { jobName, customerName }: { jobName: string; customerName: string | null },
  t: JobPageT,
): ClosedJobMoney | null {
  if (!m.customerLines) return null;
  const tax = m.taxCents ?? 0;
  const name = firstNameOf(customerName);
  const method = t(METHODS[m.paymentMethod]);
  return {
    paid: [
      ...customerLineRows(m.customerLines, { job: jobName, fee: t("jobPage.paid.fee") }).map(
        ({ key, label, cents }) => ({ key, label, value: money(cents) }),
      ),
      ...(tax === 0
        ? []
        : [
            {
              key: "tax",
              label: t("jobPage.paid.tax", { rate: taxPercentText(m.taxBasisPoints ?? 0) }),
              value: money(tax),
            },
          ]),
      {
        key: "paid",
        label: name
          ? t("jobPage.paid.by", { name, method })
          : t("jobPage.paid.byCustomer", { method }),
        value: money(m.amountCents + tax),
        isTotal: true,
      },
    ],
    split: splitRows(m, t),
    note: aboveCost(m, t),
  };
}
