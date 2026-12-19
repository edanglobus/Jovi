import type { JobListItem } from "@jovi/shared";
import { t } from "../../../i18n";
import { Button, Drawer, ErrorState, LoadingState, muted, StatusPill, text } from "../../ui";
import {
  type DrawerCustomer,
  drawerLine,
  jobLine,
  jobTitle,
  jobTotals,
  moneyText,
  nameText,
} from "../customers";
import type { CustomerJobsView } from "../hooks/use-customers";

function JobRow({ job, timeZone }: { job: JobListItem; timeZone: string }) {
  return (
    <li
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "var(--space-md)",
        paddingBlock: "var(--space-md)",
        borderBlockEnd: "1px solid var(--color-separator)",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", minInlineSize: 0 }}>
        <span style={{ ...text("body"), color: "var(--color-ink)" }}>{jobTitle(job)}</span>
        <span style={muted}>{jobLine(job, timeZone)}</span>
      </div>
      <StatusPill status={job.status} />
    </li>
  );
}

/** Total spent card and the jobs list, or loading or error inside the drawer. */
function History({
  jobs,
  businessId,
  timeZone,
}: {
  jobs: CustomerJobsView;
  businessId: string;
  timeZone: string;
}) {
  if (jobs.state === "loading") return <LoadingState label={t("customers.drawer.loading")} />;
  if (jobs.state === "error") {
    return (
      <ErrorState
        title={t("customers.drawer.error")}
        body={t("customers.drawer.errorBody")}
        onRetry={jobs.onRetry}
      />
    );
  }
  const totals = jobTotals(jobs.pages[0], businessId);
  return (
    <>
      <section
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "var(--space-xs)",
          padding: "var(--space-lg)",
          borderRadius: "var(--radius-lg)",
          background: "var(--color-soft)",
        }}
      >
        <span style={{ ...muted, ...text("caption") }}>{t("customers.drawer.spent")}</span>
        <span style={{ ...text("title2"), color: "var(--color-ink)" }}>
          {moneyText(totals.amountCents)}
        </span>
        <span style={muted}>{t("customers.drawer.jobCount", { count: totals.jobs })}</span>
      </section>
      <section>
        <h3 style={{ ...muted, ...text("caption") }}>{t("customers.drawer.jobs")}</h3>
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {jobs.pages.flatMap((page) =>
            page.items.map((job) => <JobRow key={job.id} job={job} timeZone={timeZone} />),
          )}
        </ul>
      </section>
      {jobs.state === "more_failed" ? (
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
          <span role="alert" style={muted}>
            {t("customers.drawer.moreError")}
          </span>
          <Button variant="ghost" onPress={jobs.onMore}>
            {t("ui.error.retry")}
          </Button>
        </div>
      ) : jobs.hasMore ? (
        <Button variant="ghost" onPress={jobs.onMore}>
          {t("customers.drawer.more")}
        </Button>
      ) : null}
    </>
  );
}

/** The customer beside the table (design Customer detail): money and every job, read only. */
export function CustomerDrawer({
  customer,
  jobs,
  timeZone,
  onClose,
}: {
  customer: DrawerCustomer | undefined;
  jobs: CustomerJobsView | undefined;
  timeZone: string | null;
  onClose: () => void;
}) {
  if (!customer || !jobs || timeZone === null) return null;
  return (
    <Drawer open title={nameText(customer)} onClose={onClose}>
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
        <p style={{ ...muted, ...text("subhead") }}>{drawerLine(customer)}</p>
        <History jobs={jobs} businessId={customer.businessId} timeZone={timeZone} />
      </div>
    </Drawer>
  );
}
