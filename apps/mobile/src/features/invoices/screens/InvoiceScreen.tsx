// The invoice of a job (B563, design/v4/v0-release/phone-invoice.png, a draft as phone-estimate.png): make, edit,
// send and follow it, for who has `job.close` and sees every job. What is typed and every action is in
// ../invoice-flow.ts, the reads in ../invoice-read.ts, the words in ../invoice-view.ts.
import { type JobDetail, tokens, whyNoInvoice } from "@jovi/shared";
import { Button, Card, FormNote, MoneyLines, StateCard } from "@jovi/ui";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import {
  LastPress,
  LeaveCheck,
  NotReady,
  type NotReadyState,
  PageFrame,
  PricedItems,
  TaxAndNote,
  totalLines,
} from "../../priced";
import {
  hasFooter,
  InvoiceFooter,
  InvoiceHead,
  InvoiceNotices,
  InvoiceRows,
  PageCheck,
} from "../components/InvoiceParts";
import { NewInvoice } from "../components/NewInvoice";
import { useInvoiceFlow } from "../hooks/use-invoice-flow";
import { type ReadyPage, useInvoicePage } from "../hooks/use-invoice-page";
import type { InvoiceFlow, InvoicePageView } from "../invoice-flow";
import type { InvoiceIds } from "../invoice-read";

type PageProps = { ids: InvoiceIds; actions: readonly string[] };
type Parts = { view: InvoicePageView; flow: InvoiceFlow };

export function InvoiceScreen({ businessId, jobId }: { businessId: string; jobId: string }) {
  const signedIn = useSignedIn();
  // Signing out takes the page away; nothing of it may stay meanwhile.
  if (!signedIn) return null;
  const actions = signedIn.businesses[businessId] ?? [];
  if (!actions.includes("job.close") || !actions.includes("job.view_all")) {
    return <Waiting state="noAccess" />;
  }
  const { userId } = signedIn;
  // Another person starts from nothing.
  return <InvoicePage key={userId} ids={{ userId, businessId, jobId }} actions={actions} />;
}

function Page({
  job,
  footer,
  children,
}: {
  job?: JobDetail;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <PageFrame
      title={t("invoices.title")}
      backLabel={job && t("invoices.back", { number: job.number })}
      footer={footer}
    >
      {children}
    </PageFrame>
  );
}

function Waiting(props: { state: NotReadyState; readAgain?: () => void }) {
  return (
    <Page>
      <NotReady
        {...props}
        words={{
          loading: t("invoices.loading"),
          failed: t("invoices.loadFailed"),
          offlineBody: t("invoices.offlineBody"),
        }}
      />
    </Page>
  );
}

function InvoicePage({ ids, actions }: PageProps) {
  const read = useInvoicePage(ids, actions.includes("customer.view"));
  if (read.state !== "ready") return <Waiting state={read.state} readAgain={read.readAgain} />;
  return <Loaded ids={ids} page={read} actions={actions} />;
}

function Loaded({ ids, page, actions }: PageProps & { page: ReadyPage }) {
  const { job, email, timeZone } = page;
  const canUndo = actions.includes("job.change_amount_after_close");
  const { flow, view } = useInvoiceFlow(ids, { job, canUndo });
  const isNewLook = useIsNewLook();
  const parts = { view, flow };
  if (!view.shown) {
    const reason = whyNoInvoice(job, actions.includes("customer.view"));
    return <NoInvoice {...parts} job={job} reason={reason} />;
  }
  const checks = (
    <>
      <PageCheck {...parts} name={view.shown.billTo?.name} />
      <LeaveCheck hasUnsaved={view.changed} body={t("invoices.leaveBody")} />
    </>
  );
  // The two looks stand side by side until B920 (ADR 0028).
  if (isNewLook) {
    return (
      <>
        <NewInvoice {...parts} page={page} shown={view.shown} />
        {checks}
      </>
    );
  }
  const { isEditing, isStale } = view;
  const totals = totalLines(view).filter(
    ({ key }) => key !== "tax" || isEditing || view.shown?.taxCents !== 0,
  );
  const bar = hasFooter(view) ? (
    <InvoiceFooter {...parts} hasNoEmail={email === null} />
  ) : undefined;
  return (
    <>
      <Page job={job} footer={bar}>
        <InvoiceHead view={view} email={email} timeZone={timeZone} />
        <InvoiceNotices view={view} timeZone={timeZone} />
        <PricedItems {...parts}>
          <View style={styles.totals}>
            <MoneyLines lines={totals} {...(isStale && { note: t("priced.saveForTotal") })} />
          </View>
        </PricedItems>
        {isEditing ? (
          <Card>
            <View style={styles.stack}>
              <TaxAndNote view={view} onType={flow.type} />
              <FormNote>{t("invoices.freezes")}</FormNote>
            </View>
          </Card>
        ) : null}
        {!isEditing && view.shown.note ? <NoteCard note={view.shown.note} /> : null}
        <InvoiceRows {...parts} />
      </Page>
      {checks}
    </>
  );
}

function NoteCard({ note }: { note: string }) {
  return (
    <Card>
      <FormNote>{t("priced.note")}</FormNote>
      <FormNote>{note}</FormNote>
    </Card>
  );
}

/** None yet. Looking makes nothing: its number is used at once. */
function NoInvoice({
  view: { notice, busy },
  flow,
  job,
  reason,
}: Parts & { job: JobDetail; reason: ReturnType<typeof whyNoInvoice> }) {
  const canCreate = reason === null;
  const bar =
    notice || canCreate ? (
      <>
        <LastPress
          notice={notice}
          busy={busy !== null}
          conflict={t("invoices.conflict")}
          onShowSaved={flow.showSaved}
        />
        {canCreate ? (
          <Button
            icon="plus"
            loading={busy === "create"}
            loadingLabel={t("working.creating")}
            onPress={flow.create}
          >
            {t("invoices.create")}
          </Button>
        ) : null}
      </>
    ) : undefined;
  return (
    <Page job={job} footer={bar}>
      <StateCard
        inline
        tone="neutral"
        title={t("invoices.none")}
        body={t(`invoices.create.${reason ?? "startsWith"}`)}
        action={null}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  stack: { gap: tokens.space[3] },
  totals: { padding: tokens.space[4] },
});
