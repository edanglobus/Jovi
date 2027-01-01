// Customers who didn't pay, on Money itself (B958, design/v4/servlex-look picture 12): each with its Mark paid.
// Before, they were behind "Jobs to settle".
import type { JobsToSettle } from "@jovi/shared";
import { Button, GroupCard, ListRow, TextLink } from "@jovi/ui/web";
import { useState } from "react";
import { t } from "../../../i18n";
import { useBusinesses, useUserId } from "../../auth";
import { MarkPaidCheck, NoticeLine, useMarkPaid } from "../../invoices";
import { MarkJobPaid, useMarkJobPaid } from "../../jobs";
import { AppLink, UNPAID_JOBS_HREF } from "../../ui";
import { type UnpaidRow, unpaidRows } from "../money-look";

/** The rest is one press away. */
const SHOWN_FIRST = 5;

export function UnpaidGroup({
  businessId,
  list,
  timeZone,
  canSend,
}: {
  businessId: string;
  list: JobsToSettle | undefined;
  timeZone: string;
  canSend: boolean;
}) {
  const [isOpen, setOpen] = useState(false);
  const canSeeCustomers = (useBusinesses()[businessId] ?? []).includes("customer.view");
  const markPaid = useMarkPaid(businessId, false);
  const jobPaid = useMarkJobPaid(businessId, useUserId(), false, markPaid.root);
  const { rows, elsewhere } = unpaidRows(list, { now: new Date(), timeZone, canSeeCustomers });
  const shown = isOpen ? rows : rows.slice(0, SHOWN_FIRST);
  const hidden = rows.length - shown.length + elsewhere;
  const pay = ({ unpaidJob, invoice }: UnpaidRow) => {
    if (unpaidJob) jobPaid.onAsk(unpaidJob);
    else if (invoice) markPaid.onAsk(invoice);
  };
  return (
    <div ref={markPaid.root}>
      {markPaid.notice ? <NoticeLine notice={markPaid.notice} /> : null}
      {rows.length > 0 ? (
        <GroupCard title={t("money.unpaid.title")}>
          {shown.map((row) => (
            <ListRow
              key={row.id}
              isTight
              avatar={row.name}
              title={row.name}
              line={row.line}
              {...(row.isLate && { tone: "warning" as const })}
              end={
                <>
                  <span className="money-amount">{row.amount}</span>
                  <Button
                    variant="soft"
                    size="sm"
                    aria-label={t("jobs.button.markPaidFor", { name: row.name })}
                    aria-disabled={!canSend || undefined}
                    onClick={() => {
                      if (canSend) pay(row);
                    }}
                  >
                    {t("jobs.button.markPaid")}
                  </Button>
                </>
              }
            />
          ))}
        </GroupCard>
      ) : null}
      {hidden > 0 ? (
        <p className="money-more">
          <More count={hidden} isAllShown={isOpen} onOpen={() => setOpen(true)} />
        </p>
      ) : null}
      <MarkPaidCheck check={markPaid.check} />
      <MarkJobPaid form={jobPaid.form} returnTo={null} />
    </div>
  );
}

/** Opens the rest here; what the API did not send is in Jobs. */
function More({
  count,
  isAllShown,
  onOpen,
}: {
  count: number;
  isAllShown: boolean;
  onOpen: () => void;
}) {
  const label = t("money.toSettle.more", { count });
  if (!isAllShown) return <TextLink onClick={onOpen}>{label}</TextLink>;
  return (
    <TextLink href={UNPAID_JOBS_HREF} render={<AppLink href={UNPAID_JOBS_HREF}>{label}</AppLink>}>
      {label}
    </TextLink>
  );
}
