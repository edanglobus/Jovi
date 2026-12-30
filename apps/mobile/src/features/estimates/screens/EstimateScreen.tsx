// The estimate of a job (B485, design/v4/v0-release/phone-estimate.png): build, save, send and follow it,
// for who has `job.close`. What is typed and every action is in ../estimate-flow.ts, the reads in
// ../estimate-read.ts, the words in ../estimate-view.ts.
import { FormNote } from "@jovi/ui";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { LeaveCheck, NotReady, type NotReadyState, PageFrame, PricedItems } from "../../priced";
import { SendCheck } from "../components/EstimateDialogs";
import { EstimateFooter, hasFooter } from "../components/EstimateFooter";
import {
  CustomerAnswer,
  EmailProblem,
  EstimateDetails,
  EstimateHead,
  EstimateOptions,
  EstimateTotals,
} from "../components/EstimateParts";
import { NewEstimate } from "../components/NewEstimate";
import type { EstimateIds } from "../estimate-read";
import { useEstimateFlow } from "../hooks/use-estimate-flow";
import { type ReadyPage, useEstimatePage } from "../hooks/use-estimate-page";

type PageProps = { ids: EstimateIds; actions: readonly string[] };

export function EstimateScreen({ businessId, jobId }: { businessId: string; jobId: string }) {
  const signedIn = useSignedIn();
  // Signing out takes the page away; nothing of it may stay meanwhile.
  if (!signedIn) return null;
  const actions = signedIn.businesses[businessId] ?? [];
  if (!actions.includes("job.close")) return <Waiting state="noAccess" />;
  const { userId } = signedIn;
  // Another person starts from nothing.
  return <Estimate key={userId} ids={{ userId, businessId, jobId }} actions={actions} />;
}

function Page({ footer, children }: { footer?: ReactNode; children: ReactNode }) {
  return (
    <PageFrame title={t("estimates.title")} footer={footer}>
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
          loading: t("estimates.loading"),
          failed: t("estimates.loadFailed"),
          offlineBody: t("estimates.offlineBody"),
        }}
      />
    </Page>
  );
}

function Estimate({ ids, actions }: PageProps) {
  const read = useEstimatePage(ids, actions);
  if (read.state !== "ready") return <Waiting state={read.state} readAgain={read.readAgain} />;
  return <Loaded ids={ids} page={read} canDecide={actions.includes("job.view_all")} />;
}

function Loaded({
  ids,
  page,
  canDecide,
}: {
  ids: EstimateIds;
  page: ReadyPage;
  canDecide: boolean;
}) {
  const { job, email, timeZone } = page;
  const { flow, view } = useEstimateFlow(ids, page, canDecide);
  const isNewLook = useIsNewLook();
  const checks = (
    <>
      <SendCheck view={view} flow={flow} />
      <LeaveCheck hasUnsaved={view.changed} body={t("estimates.leaveBody")} />
    </>
  );
  // The two looks stand side by side until B920 (ADR 0028).
  if (isNewLook) {
    return (
      <>
        <NewEstimate view={view} flow={flow} page={page} />
        {checks}
      </>
    );
  }
  const { shown, isEditing, held } = view;
  const parts = { view, flow };
  const needsEmail = isEditing || view.marked !== null;
  const bar = hasFooter(view) ? (
    <EstimateFooter {...parts} hasNoEmail={email === null && needsEmail} />
  ) : undefined;
  return (
    <>
      <Page footer={bar}>
        <EstimateHead view={view} job={job} email={email} />
        <EmailProblem {...parts} timeZone={timeZone} />
        {isEditing && held.previous?.status === "sent" ? (
          <FormNote>{t("priced.stillStands", { version: held.previous.version })}</FormNote>
        ) : null}
        {isEditing || shown ? (
          <>
            <PricedItems {...parts} />
            {/* Before the first price there is nothing to add up. */}
            {view.hasItems ? <EstimateTotals view={view} /> : null}
          </>
        ) : (
          <FormNote>{t("estimates.closedNone")}</FormNote>
        )}
        {isEditing ? <EstimateOptions {...parts} /> : null}
        {shown && !isEditing ? <EstimateDetails estimate={shown} timeZone={timeZone} /> : null}
        {view.actions.includes("decide") ? <CustomerAnswer {...parts} /> : null}
      </Page>
      {checks}
    </>
  );
}
