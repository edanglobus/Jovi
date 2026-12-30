// One settle-up (design new-settle-ups-job-share-and-give-backs S.2): who closed it, its totals,
// its jobs (a job opens its read-only screen) and Export. Nothing here changes the settle-up. A tech
// opens their own one from My settle-ups (B317), with the words from their side.
import { type SettleUpDetail, tokens } from "@jovi/shared";
import {
  AmountCard,
  Button,
  GroupCard,
  JobRow,
  ListRow,
  MoneyLines,
  NewGroups,
  PageFooter,
  TextLink,
} from "@jovi/ui";
import { useLocalSearchParams, useRouter } from "expo-router";
import { type ComponentProps, type ReactNode, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { BackPage, ReadNote, useBusinessName } from "../../shell";
import { useSettleUp } from "../hooks/use-settle-up";
import { openSettleUpAs } from "../my-settle-ups";
import {
  jobsShown,
  type SettleUpExportState,
  type SettleUpsState,
  type SettleUpView,
  settleUpHeader,
  settleUpJobRoute,
  settleUpTotalRows,
} from "../settle-ups";
import { settledJobLook, settleUpPage } from "../settle-ups-look";

export function SettleUpScreen() {
  const signedIn = useSignedIn();
  const { settlementId, businessId, side } = useLocalSearchParams<{
    settlementId: string;
    businessId?: string;
    side?: string;
  }>();
  if (!signedIn || typeof settlementId !== "string") return null;
  const opener = openSettleUpAs(signedIn.businesses, signedIn.userId, { businessId, side });
  if (!opener) return null;
  return (
    <SettleUp
      businessId={opener.businessId}
      settlementId={settlementId}
      techUserId={opener.techUserId}
    />
  );
}

/** techUserId: set when the tech opens their own settle-up; null for the owner. */
function SettleUp({
  businessId,
  settlementId,
  techUserId,
}: {
  businessId: string;
  settlementId: string;
  techUserId: string | null;
}) {
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const one = useSettleUp(businessId, settlementId);
  const businessName = useBusinessName(techUserId ?? "", businessId, techUserId !== null);
  const view: SettleUpView =
    techUserId === null ? { side: "owner" } : { side: "tech", businessName };
  const parent =
    techUserId === null
      ? ({ label: t("settleUps.title"), href: "/settle-ups" } as const)
      : ({ label: t("mySettleUps.title"), href: "/settle-ups/mine" } as const);
  const [expanded, setExpanded] = useState(false);
  const detail = one.detail;

  const isNewLook = useIsNewLook();
  if (!detail) {
    const page = (
      <BackPage title={t("settleUps.one")} parent={parent}>
        <NotLoaded state={one.state} retry={one.retry} />
      </BackPage>
    );
    return isNewLook ? <NewGroups>{page}</NewGroups> : page;
  }

  const { title, closedLine } = settleUpHeader(detail, new Date(), view);
  const rows = settleUpTotalRows(detail, view);
  const paid = rows.find((row) => row.key === "paid");
  const jobs = jobsShown(detail.jobs, expanded, detail.timeZone);

  const footer = (
    <PageFooter isFloating={isNewLook} bottomInset={bottom}>
      <ExportError state={one.exportState} />
      <Button
        variant="secondary"
        loading={one.exportState === "exporting"}
        loadingLabel={t("history.exporting")}
        onPress={one.runExport}
      >
        {t("settleUps.export")}
      </Button>
    </PageFooter>
  );
  if (isNewLook) {
    return (
      <NewSettleUp
        {...{ detail, view, parent, footer, expanded }}
        onMore={() => setExpanded(true)}
      />
    );
  }
  return (
    <BackPage title={title} parent={parent} footer={footer}>
      <ScrollView contentContainerStyle={styles.content}>
        {paid ? <AmountCard label={paid.label} amount={paid.value} line={closedLine} /> : null}
        <GroupCard title={jobs.title}>
          {jobs.rows.map((row) => (
            <ListRow
              key={row.jobId}
              title={row.title}
              line={row.subtitle}
              amount={row.amount}
              onPress={() => router.push(settleUpJobRoute(row.jobId))}
            />
          ))}
          {jobs.moreLabel ? (
            <View style={styles.more}>
              <TextLink onPress={() => setExpanded(true)}>{jobs.moreLabel}</TextLink>
            </View>
          ) : null}
        </GroupCard>
        {/* The amount and the number of jobs stand above. */}
        <GroupCard title={t("settleUps.sums")}>
          {rows
            .filter(({ key }) => key !== "paid" && key !== "jobsClosed")
            .map((row) => (
              <ListRow accessible key={row.key} title={row.label} amount={row.value} />
            ))}
        </GroupCard>
      </ScrollView>
    </BackPage>
  );
}

/** So many show at once: a week of one tech. */
const FEW_JOBS = 5;

/** Who paid whom, how it adds up, then the jobs (B912, design/v4/servlex-look/31-finding-and-settling.webp). */
function NewSettleUp({
  detail,
  view,
  parent,
  footer,
  expanded,
  onMore,
}: {
  detail: SettleUpDetail;
  view: SettleUpView;
  parent: ComponentProps<typeof BackPage>["parent"];
  footer: ReactNode;
  expanded: boolean;
  onMore: () => void;
}) {
  const router = useRouter();
  const page = settleUpPage(detail, new Date(), view);
  const {
    title,
    moreLabel,
    rows: shown,
  } = jobsShown(detail.jobs, expanded || detail.jobs.length <= FEW_JOBS, detail.timeZone);
  return (
    <NewGroups>
      <BackPage title={page.title} subtitle={page.subtitle} parent={parent} footer={footer}>
        <ScrollView contentContainerStyle={styles.content}>
          <AmountCard label={page.title} amount={page.amount} isOnPage />
          <GroupCard title={t("settleUps.sums")}>
            <View style={styles.lines}>
              <MoneyLines lines={page.lines} />
            </View>
          </GroupCard>
          <GroupCard title={title} amount={page.jobsTotal}>
            {detail.jobs.slice(0, shown.length).map((job) => {
              const { amount, ...words } = settledJobLook(job, detail.timeZone);
              return (
                <JobRow
                  key={job.jobId}
                  {...words}
                  end={{ top: amount }}
                  onPress={() => router.push(settleUpJobRoute(job.jobId))}
                />
              );
            })}
            {moreLabel ? (
              <View style={styles.more}>
                <TextLink onPress={onMore}>{moreLabel}</TextLink>
              </View>
            ) : null}
          </GroupCard>
        </ScrollView>
      </BackPage>
    </NewGroups>
  );
}

function NotLoaded({ state, retry }: { state: SettleUpsState; retry: () => void }) {
  if (state === "loading") return <ReadNote text={t("settleUps.oneLoading")} />;
  const again = { label: t("history.retry"), onPress: retry };
  if (state === "offline") {
    return <ReadNote text={t("history.offline")} line={t("history.offlineBody")} retry={again} />;
  }
  if (state === "refused") return <ReadNote text={t("settleUps.refused")} retry={again} />;
  return (
    <ReadNote
      isPage
      text={t("settleUps.oneFailed")}
      line={t("history.failedBody")}
      isError
      retry={again}
    />
  );
}

/** Over the button, which stays on. */
function ExportError({ state }: { state: SettleUpExportState }) {
  if (state === "offline") {
    return <ReadNote text={t("history.offline")} line={t("history.offlineBody")} />;
  }
  if (state !== "failed") return null;
  return <ReadNote text={t("history.exportFailed")} line={t("history.exportFailedBody")} isError />;
}

const styles = StyleSheet.create({
  lines: { padding: tokens.space[4] },
  content: { gap: tokens.space[4], paddingBottom: tokens.space[6] },
  more: { alignItems: "center", paddingVertical: tokens.space[3] },
});
