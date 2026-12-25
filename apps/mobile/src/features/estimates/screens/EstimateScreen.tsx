// The estimate of a job (B485, design/v4/v0-release/phone-estimate.png): build, save, send and follow it,
// for who has `job.close`. What is typed and every action is in ../estimate-flow.ts, the reads in
// ../estimate-read.ts, the words in ../estimate-view.ts.
import { DetailPage, FormNote, StateCard } from "@jovi/ui";
import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { LeaveCheck, SendCheck } from "../components/EstimateDialogs";
import { EstimateFooter, hasFooter } from "../components/EstimateFooter";
import { EstimateItems } from "../components/EstimateItems";
import {
  CustomerAnswer,
  EmailProblem,
  EstimateDetails,
  EstimateHead,
  EstimateOptions,
  EstimateTotals,
} from "../components/EstimateParts";
import type { EstimateIds } from "../estimate-read";
import { useEstimateFlow } from "../hooks/use-estimate-flow";
import { type ReadyPage, useEstimatePage } from "../hooks/use-estimate-page";

type PageProps = { ids: EstimateIds; actions: readonly string[] };

export function EstimateScreen({ businessId, jobId }: { businessId: string; jobId: string }) {
  const signedIn = useSignedIn();
  // Signing out takes the page away; nothing of it may stay meanwhile.
  if (!signedIn) return null;
  const actions = signedIn.businesses[businessId] ?? [];
  if (!actions.includes("job.close")) {
    return (
      <Page>
        <StateCard
          inline
          tone="neutral"
          title={t("estimates.noAccess")}
          body={t("estimates.noAccessBody")}
        />
      </Page>
    );
  }
  const { userId } = signedIn;
  // Another person starts from nothing.
  return <Estimate key={userId} ids={{ userId, businessId, jobId }} actions={actions} />;
}

function Page({ footer, children }: { footer?: ReactNode; children: ReactNode }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <DetailPage
      title={t("estimates.title")}
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/today"))}
      backLabel={t("common.back")}
      insets={insets}
      footer={footer}
    >
      {children}
    </DetailPage>
  );
}

function Estimate({ ids, actions }: PageProps) {
  const read = useEstimatePage(ids, actions);
  if (read.state === "ready") {
    return <Loaded ids={ids} page={read} canDecide={actions.includes("job.view_all")} />;
  }
  const { readAgain, state } = read;
  if (state === "loading") {
    return (
      <Page>
        <StateCard inline tone="neutral" title={t("estimates.loading")} />
      </Page>
    );
  }
  const isNoJob = state === "noJob";
  const words = state === "failed" ? "loadFailed" : state;
  return (
    <Page>
      <StateCard
        inline
        tone={isNoJob ? "neutral" : state === "failed" ? "danger" : "warning"}
        title={t(`estimates.${words}`)}
        body={t(`estimates.${words}Body`)}
        action={isNoJob ? null : { label: t("estimates.tryAgain"), onPress: readAgain }}
      />
    </Page>
  );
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
          <FormNote>{t("estimates.stillStands", { version: held.previous.version })}</FormNote>
        ) : null}
        {isEditing || shown ? (
          <>
            <EstimateItems {...parts} />
            <EstimateTotals view={view} />
          </>
        ) : (
          <FormNote>{t("estimates.closedNone")}</FormNote>
        )}
        {isEditing ? <EstimateOptions {...parts} /> : null}
        {shown && !isEditing ? <EstimateDetails estimate={shown} timeZone={timeZone} /> : null}
        {view.actions.includes("decide") ? <CustomerAnswer {...parts} /> : null}
      </Page>
      <SendCheck {...parts} />
      <LeaveCheck hasUnsaved={view.changed} />
    </>
  );
}
