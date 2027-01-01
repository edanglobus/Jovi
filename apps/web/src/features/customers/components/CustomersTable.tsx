import { type CustomerListItem, type CustomerSearchPage, callUrl } from "@jovi/shared";
import { DataTable, type DataTableColumn, DataTableText, TextLink } from "@jovi/ui/web";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { phoneText, useNow, useOpenNewJob } from "../../ui";
import {
  cardLine,
  customerText,
  heldText,
  lastJobText,
  newJobFor,
  newJobText,
  spentText,
} from "../customers";
import { lastJobWords, paidYouText } from "../customers-look";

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

// The new look (B958, design/v4/servlex-look picture 13): the phone to call, and $0 in gray.
const lookColumns = (timeZone: string, now: Date): DataTableColumn<CustomerListItem>[] => [
  {
    id: "customer",
    header: t("customers.column.customer"),
    width: 220,
    minWidth: 120,
    outline: "person",
    cell: (customer) => <DataTableText {...customerText(customer)} />,
  },
  {
    id: "phone",
    header: t("customers.look.phone"),
    width: 130,
    besideNeeds: "wide",
    outline: "line",
    cell: ({ phone }) => <TextLink href={callUrl(phone)}>{phoneText(phone)}</TextLink>,
  },
  {
    id: "lastJob",
    header: t("customers.column.lastJob"),
    width: 200,
    minWidth: 120,
    outline: "line",
    cell: (customer) => <DataTableText top={lastJobWords(customer, timeZone, now)} />,
  },
  {
    id: "jobs",
    header: t("customers.column.jobs"),
    align: "end",
    width: 70,
    besideNeeds: "medium",
    outline: "line",
    cell: (customer) => customer.pastJobCount,
  },
  {
    id: "paid",
    header: t("customers.look.paidYou"),
    align: "end",
    width: 110,
    besideNeeds: "medium",
    outline: "line",
    cell: ({ spentCents }) => (
      <DataTableText top={paidYouText(spentCents)} muted={spentCents === 0} />
    ),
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
  canAddJob = false,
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
  /** New look: New job on the row, with the customer in it. */
  canAddJob?: boolean;
  isNewLook?: boolean;
}) {
  // Ticks each minute: at midnight "Today" becomes a date.
  const now = useNow();
  const openNewJob = useOpenNewJob();
  const newJob = isNewLook && canAddJob ? openNewJob : null;
  return (
    <DataTable
      label={t("customers.title")}
      columns={isNewLook ? lookColumns(timeZone, now) : columns(timeZone, now)}
      rows={page.items}
      rowId={(customer) => customer.id}
      rowOpen={{
        label: (customer) => t("customers.open", { name: customerText(customer).top }),
        onOpen: (customer) => onSelect(customer.id),
        openId,
        beside: true,
      }}
      {...(newJob && {
        rowAction: {
          columnLabel: t("customers.look.newJob"),
          isOnHover: true,
          forRow: (customer: CustomerListItem) => ({
            label: t("customers.look.newJob"),
            name: newJobText(customer),
            onSelect: () => newJob(newJobFor(customer)),
          }),
        },
      })}
      card={(customer) => ({
        start: <DataTableText {...customerText(customer)} />,
        end: isNewLook ? (
          <DataTableText top={paidYouText(customer.spentCents)} muted={customer.spentCents === 0} />
        ) : (
          <DataTableText top={spentText(customer.spentCents)} />
        ),
        // Two lines in a phone's window: who, where and the money say enough.
        ...(!isNewLook && { note: cardLine(customer, timeZone, now) }),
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
