import type { CustomerListItem, CustomerSearchPage } from "@jovi/shared";
import { DataTable, type DataTableColumn, DataTableText } from "@jovi/ui/web";
import { type ReactNode, useMemo } from "react";
import { t } from "../../../i18n";
import { useNow } from "../../ui";
import { cardLine, customerText, heldText, lastJobText, spentText } from "../customers";

// Widths of the design (387:6005). Beside an open panel a narrow table keeps who and when.
const columns = (timeZone: string, now: Date): DataTableColumn<CustomerListItem>[] => [
  {
    id: "customer",
    header: t("customers.column.customer"),
    width: 220,
    minWidth: 120,
    outline: "person",
    cell: (customer) => <DataTableText {...customerText(customer)} />,
  },
  {
    id: "lastJob",
    header: t("customers.column.lastJob"),
    width: 130,
    minWidth: 110,
    cell: (customer) => <DataTableText {...lastJobText(customer, timeZone, now)} />,
  },
  {
    id: "jobs",
    header: t("customers.column.jobs"),
    width: 90,
    besideNeeds: "medium",
    outline: "line",
    cell: (customer) => customer.pastJobCount,
  },
  {
    id: "spent",
    header: t("customers.column.spent"),
    align: "end",
    width: 110,
    besideNeeds: "medium",
    outline: "line",
    cell: (customer) => <DataTableText top={spentText(customer.spentCents)} />,
  },
];

/** One row per customer (design/v4/side-panel/web-customer.png); under 900 px they are cards. */
export function CustomersTable({
  page,
  timeZone,
  openId,
  onSelect,
  isLoadingMore,
  onMore,
  empty,
  outline = false,
  isFound = false,
  isNewLook = false,
}: {
  page: CustomerSearchPage;
  timeZone: string;
  /** The customer in the panel, in the list or not. */
  openId: string | undefined;
  onSelect: (id: string) => void;
  isLoadingMore: boolean;
  onMore: () => void;
  /** In the rows' place when there are none. */
  empty?: ReactNode;
  /** With `empty`: the shape of the rows to come. */
  outline?: boolean;
  /** The rows are what a search found, not the latest. */
  isFound?: boolean;
  isNewLook?: boolean;
}) {
  // Ticks each minute: at midnight "Today" becomes a date.
  const now = useNow();
  const { items } = page;
  const hasTitle = isNewLook && !isFound && items.length > 0;
  const rows = useMemo(
    () =>
      hasTitle
        ? {
            groups: [
              {
                id: "latest",
                title: t("customers.latest"),
                titleStep: "accepted" as const,
                rows: items,
              },
            ],
          }
        : { rows: items },
    [hasTitle, items],
  );
  return (
    <DataTable
      label={t("customers.title")}
      columns={columns(timeZone, now)}
      {...rows}
      rowId={(customer) => customer.id}
      rowOpen={{
        label: (customer) => t("customers.open", { name: customerText(customer).top }),
        onOpen: (customer) => onSelect(customer.id),
        openId,
        beside: true,
      }}
      card={(customer) => ({
        start: <DataTableText {...customerText(customer)} />,
        end: <DataTableText top={spentText(customer.spentCents)} />,
        note: cardLine(customer, timeZone, now),
      })}
      empty={empty}
      outline={outline}
      {...(page.items.length > 0 && { footerNote: heldText(page) })}
      {...(page.nextCursor !== null && {
        loadMore: { label: t("customers.more"), onLoad: onMore, loading: isLoadingMore },
      })}
    />
  );
}
