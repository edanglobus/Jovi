import { type SettleGroup, settleGroupJobs } from "@jovi/shared";
import {
  DataTable,
  type DataTableCard,
  type DataTableColumn,
  type DataTableGroup,
  DataTableText,
  TextLink,
} from "@jovi/ui/web";
import { useState } from "react";
import { t } from "../../../i18n";
import type { MarkPaid } from "../../invoices";
import type { MarkJobPaidView } from "../../jobs";
import { useIsNewLook } from "../../new-look";
import { AppLink, UNPAID_JOBS_HREF } from "../../ui";
import type { SettleView } from "../hooks/use-settle";
import {
  pair,
  type SettleRow,
  type SettleWords,
  settleGroupWords,
  settleRow,
} from "../jobs-to-settle";
import { moneyTechHref } from "../url";

const TAX_WIDTH = 270;

const columns: DataTableColumn<SettleRow>[] = [
  {
    id: "customer",
    header: t("money.toSettle.column.customer"),
    width: 300,
    minWidth: 160,
    cell: (row) => <DataTableText {...row.customer} />,
  },
  {
    id: "tech",
    header: t("money.toSettle.column.tech"),
    width: 200,
    minWidth: 130,
    cell: (row) => <DataTableText {...row.tech} />,
  },
  {
    id: "day",
    header: t("money.toSettle.column.day"),
    width: 150,
    cell: (row) => <DataTableText {...row.day} />,
  },
  {
    id: "amount",
    header: t("money.toSettle.column.amount"),
    align: "end",
    width: 140,
    cell: (row) => <DataTableText {...row.amount} />,
  },
];

/** "Invoice 1042, includes $1,008.00 tax" on one line; rows without tax keep the design's width. */
const taxColumns = columns.map((column) =>
  column.id === "amount" ? { ...column, width: TAX_WIDTH } : column,
);

const cardOf = (row: SettleRow): DataTableCard => ({
  start: <DataTableText {...row.customer} />,
  end: <DataTableText {...row.amount} />,
  // The wait stands out on its own line; a time does not need one.
  note:
    row.invoice || row.day.bottom === undefined ? (
      <DataTableText {...row.day} />
    ) : (
      pair(row.day.top, row.day.bottom)
    ),
});

/** "4 more jobs" shows them; past what the API sends, the rest are on a page of their own. */
function More({
  hidden,
  elsewhere,
  href,
  onOpen,
}: {
  hidden: number;
  elsewhere: number;
  href: string;
  onOpen: () => void;
}) {
  if (hidden > 0) {
    return <TextLink onClick={onOpen}>{t("money.toSettle.more", { count: hidden })}</TextLink>;
  }
  const label = t("money.toSettle.more", { count: elsewhere });
  return (
    <TextLink href={href} render={<AppLink href={href}>{label}</AppLink>}>
      {label}
    </TextLink>
  );
}

/** One band per group: customers, then each tech with Settle up (B670). */
export function ToSettleTable({
  groups,
  businessId,
  words,
  canSettle,
  canSend,
  onSettleUp,
  onMarkPaid,
  onMarkJobPaid,
}: {
  groups: SettleGroup[];
  businessId: string;
  words: SettleWords;
  /** Without it no tech has the button. */
  canSettle: boolean;
  /** False while offline or stale: the buttons stay but do nothing. */
  canSend: boolean;
  onSettleUp: SettleView["open"];
  onMarkPaid: MarkPaid["onAsk"];
  onMarkJobPaid: MarkJobPaidView["onAsk"];
}) {
  const [openIds, setOpenIds] = useState<readonly string[]>([]);
  const isNewLook = useIsNewLook();
  const bands = groups.map((group): DataTableGroup<SettleRow> => {
    const { id, title, note, tech } = settleGroupWords(group, words.timeZone);
    const { jobs, hidden, elsewhere } = settleGroupJobs(group, openIds.includes(id));
    return {
      id,
      title,
      note,
      action:
        tech && canSettle
          ? {
              label: t("money.settleUp"),
              isSoft: isNewLook,
              name: t("money.settleUpWith", { name: tech.name }),
              busy: !canSend,
              onSelect: () => onSettleUp(tech),
            }
          : undefined,
      more:
        hidden + elsewhere > 0 ? (
          <More
            hidden={hidden}
            elsewhere={elsewhere}
            href={
              group.techId === null ? UNPAID_JOBS_HREF : moneyTechHref(businessId, group.techId)
            }
            onOpen={() => setOpenIds((now) => [...now, id])}
          />
        ) : null,
      rows: jobs.map((job) => settleRow(id, job, words, group.settledAt)),
    };
  });
  return (
    <DataTable
      label={t("money.toSettle.title")}
      columns={bands.some(({ rows }) => rows.some((row) => row.saysTax)) ? taxColumns : columns}
      groups={bands}
      rowId={(row) => row.id}
      rowAction={{
        columnLabel: t("jobs.column.button"),
        forRow: ({ invoice, unpaidJob, name }) =>
          (unpaidJob ?? invoice) && {
            label: t("jobs.button.markPaid"),
            isSoft: isNewLook,
            name: t("jobs.button.markPaidFor", { name }),
            busy: !canSend,
            onSelect: () => {
              if (unpaidJob) onMarkJobPaid(unpaidJob);
              else if (invoice) onMarkPaid(invoice);
            },
          },
      }}
      card={cardOf}
    />
  );
}
