// `/money/to-settle` (B670): every job with open money, by customers and by tech. Settle up closes a
// tech's whole balance as in Money, Mark paid is the Jobs page's own. The API counts and sums.
import { settleGroupsOf, settleListSides } from "@jovi/shared";
import { Card, EmptyRow, Segmented, StatStrip } from "@jovi/ui/web";
import { personName, t } from "../../../i18n";
import { useBusinesses, useUserId } from "../../auth";
import { MarkPaidCheck, NoticeLine, useMarkPaid } from "../../invoices";
import { MarkJobPaid, type MarkJobPaidView, useMarkJobPaid } from "../../jobs";
import {
  Banner,
  Breadcrumb,
  EmptyState,
  ErrorState,
  LoadingState,
  OfflineBanner,
  PageHeader,
} from "../../ui";
import { SettleCheck } from "../components/SettleCheck";
import { ToSettleTable } from "../components/ToSettleTable";
import { type JobsToSettleView, useJobsToSettle } from "../hooks/use-jobs-to-settle";
import { toSettleTotals } from "../jobs-to-settle";
import { moneyBusiness, techLabel } from "../money";

/** Offline, a failed reload, a changed balance, or a Confirm that failed after its check was closed. */
function Banners({ view }: { view: JobsToSettleView }) {
  const { state, settle, list } = view;
  const missed = list?.groups.find((one) => settle.missed && one.techId === settle.missed.techId);
  return (
    <>
      {state === "offline" ? <OfflineBanner onRetry={view.onRetry} /> : null}
      {state === "stale" ? (
        <Banner
          type="warning"
          title={t("money.stale")}
          body={t("money.toSettle.staleBody")}
          action={{ label: t("ui.error.retry"), onPress: view.onRetry }}
        />
      ) : null}
      {settle.note ? (
        <Banner
          type={settle.note.isSquare ? "success" : "warning"}
          title={settle.note.text}
          body=""
        />
      ) : null}
      {missed ? (
        <Banner
          type="error"
          title={t(settle.missed?.unsure ? "money.settle.unsure" : "money.settle.failed")}
          body={techLabel(missed.totalCents, personName(missed.techName))}
        />
      ) : null}
    </>
  );
}

function Body({
  view,
  onMarkPaid,
  onMarkJobPaid,
}: {
  view: JobsToSettleView;
  onMarkPaid: ReturnType<typeof useMarkPaid>["onAsk"];
  onMarkJobPaid: MarkJobPaidView["onAsk"];
}) {
  const { state, list, timeZone, businessId } = view;
  const me = useUserId();
  if (state === "loading") return <LoadingState label={t("money.toSettle.loading")} />;
  if (state === "error") {
    return <ErrorState isPage title={t("money.toSettle.error")} onRetry={view.onRetry} />;
  }
  // No zone yet: nothing with a date shows in the wrong zone.
  if (!list || timeZone === null || businessId === null) return null;
  if (list.groups.length === 0) {
    return (
      <Card style={{ padding: 0 }}>
        <EmptyRow
          tone="done"
          title={t("money.toSettle.allSettled")}
          body={t("money.toSettle.allSettledBody")}
        />
      </Card>
    );
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
      <StatStrip items={toSettleTotals(list)} />
      <ToSettleTable
        groups={settleGroupsOf(list, view.side)}
        businessId={businessId}
        words={{ now: new Date(), timeZone, canSeeCustomers: view.canSeeCustomers, me }}
        canSettle={view.canSettle}
        canSend={view.canSend}
        onSettleUp={view.settle.open}
        onMarkPaid={onMarkPaid}
        onMarkJobPaid={onMarkJobPaid}
      />
    </div>
  );
}

/** All, Techs, Customers with their counts; none when there is nothing to pick from. */
function Filter({ view }: { view: JobsToSettleView }) {
  const { list } = view;
  if (!list || list.groups.length === 0) return null;
  return (
    <Segmented
      label={t("money.toSettle.filter")}
      options={settleListSides(list).map((side) => ({
        value: side,
        label: t(`money.toSettle.side.${side}`, { count: list.counts[side] }),
      }))}
      value={view.side}
      onValueChange={view.onSide}
    />
  );
}

function ListOfBusiness() {
  const view = useJobsToSettle();
  const { list } = view;
  const markPaid = useMarkPaid(view.businessId, view.wasRefused);
  const jobPaid = useMarkJobPaid(view.businessId, useUserId(), view.wasRefused, markPaid.root);
  const count = list?.counts.all ?? 0;
  return (
    <>
      <div ref={markPaid.root} style={{ isolation: "isolate" }}>
        <PageHeader
          eyebrow={
            <Breadcrumb
              above={[{ label: t("money.title"), href: "/money" }]}
              here={t("money.toSettle.title")}
            />
          }
          title={t("money.toSettle.title")}
          {...(count > 0 && { subtitle: t("money.toSettle.subtitle", { count }) })}
          actions={<Filter view={view} />}
        />
        {view.state === "no_access" ? (
          <EmptyState icon="user" title={t("money.noAccess")} body={t("money.noAccessBody")} />
        ) : (
          <>
            <Banners view={view} />
            {markPaid.notice ? <NoticeLine notice={markPaid.notice} /> : null}
            <Body view={view} onMarkPaid={markPaid.onAsk} onMarkJobPaid={jobPaid.onAsk} />
          </>
        )}
      </div>
      <SettleCheck settle={view.settle} canSend={view.canSend} />
      <MarkPaidCheck check={markPaid.check} />
      <MarkJobPaid form={jobPaid.form} returnTo={null} />
    </>
  );
}

/** Another business starts over: all state is under the key, so no open check, note or late answer of the one before is left. */
export function JobsToSettlePage() {
  return <ListOfBusiness key={moneyBusiness(useBusinesses())} />;
}
