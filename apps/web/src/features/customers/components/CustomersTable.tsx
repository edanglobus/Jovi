import type { CustomerListItem } from "@jovi/shared";
import type { CSSProperties } from "react";
import { t } from "../../../i18n";
import { type Column, oneLine, phoneText, Table } from "../../ui";
import { lastJobText, moneyText, nameText } from "../customers";

const right: CSSProperties = { display: "block", textAlign: "end", whiteSpace: "nowrap" };

/** Long words stay on one line cut with "…"; the full text is in the title (Long content). */
function Cut({ words }: { words: string }) {
  return (
    <span style={oneLine} title={words}>
      {words}
    </span>
  );
}

const columns = (timeZone: string): Column<CustomerListItem>[] => [
  {
    key: "customer",
    header: t("customers.column.customer"),
    cell: (customer) => <Cut words={nameText(customer)} />,
  },
  {
    key: "phone",
    header: t("customers.column.phone"),
    cell: (customer) => <span style={{ whiteSpace: "nowrap" }}>{phoneText(customer.phone)}</span>,
  },
  {
    key: "address",
    header: t("customers.column.address"),
    cell: (customer) => <Cut words={customer.lastAddress ?? t("customers.none")} />,
  },
  {
    key: "lastJob",
    header: t("customers.column.lastJob"),
    cell: (customer) => <Cut words={lastJobText(customer, timeZone)} />,
  },
  {
    key: "jobs",
    header: t("customers.column.jobs"),
    cell: (customer) => <span style={right}>{customer.pastJobCount}</span>,
  },
  {
    key: "spent",
    header: t("customers.column.spent"),
    cell: (customer) => <span style={right}>{moneyText(customer.spentCents)}</span>,
  },
];

/** One row per customer (design Customers list); a click or Enter opens their drawer. */
export function CustomersTable({
  customers,
  timeZone,
  selectedId,
  onSelect,
}: {
  customers: CustomerListItem[];
  timeZone: string;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    // Beside an open panel the columns may not fit: they scroll, none is cut off (until B348).
    <div style={{ overflowX: "auto" }}>
      <Table
        columns={columns(timeZone)}
        rows={customers}
        selectedId={selectedId ?? undefined}
        onSelect={onSelect}
      />
    </div>
  );
}
