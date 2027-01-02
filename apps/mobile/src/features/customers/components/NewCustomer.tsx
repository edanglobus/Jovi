// One customer in the new look (B914, design/v4/servlex-look/8-the-business.webp): reach them, three numbers, then their
// jobs or what is good to know. Words in ../customers-look.ts.
import { type CustomerCard, tokens } from "@jovi/shared";
import {
  ActionTiles,
  CardPart,
  DayNumbers,
  FormNote,
  GroupCard,
  InfoRow,
  JobRow,
  NewGroups,
  PageFooter,
  RowButton,
  Segmented,
} from "@jovi/ui";
import { router } from "expo-router";
import { type ReactElement, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { CopyCard } from "../../copy-details";
import { useContactTiles } from "../../job-page";
import { jobRowRoute } from "../../job-routes";
import { BackPage } from "../../shell";
import { jobRoute } from "../../tech-job";
import { type CustomerJob, customerHead, customerJobLook, customerJobs } from "../customers-look";
import type { useCustomer } from "../hooks/use-customer";
import { customersRoute } from "../routes";
import { JobsNote } from "./JobsNote";
import { RetryLine } from "./RetryLine";

type Tab = "jobs" | "about";
type Props = {
  customer: CustomerCard;
  read: ReturnType<typeof useCustomer>;
  onEdit: (() => void) | null;
  /** The button, for who may create jobs. */
  newJob: ReactElement | null;
};

export function NewCustomer({ customer, read, onEdit, newJob }: Props) {
  const { bottom } = useSafeAreaInsets();
  const { isStale, jobs, timeZone } = read;
  const { query, items } = jobs;
  const [tab, setTab] = useState<Tab>("jobs");
  const { tiles, hasFailed } = useContactTiles({
    phone: customer.phone,
    address: customer.lastAddress,
  });
  const openJob = useOpenJob(customer.businessId);
  const now = new Date();
  const me = useSignedIn()?.userId ?? null;
  const head = customerHead(customer, jobs.total, timeZone, now);
  const isJobs = tab === "jobs";
  const row = ({ item: { job, part } }: { item: CustomerJob }) => {
    const onPress = openJob(job);
    return (
      <View style={part.isFirst ? styles.nextCard : undefined}>
        <CardPart {...part}>
          <JobRow {...customerJobLook(job, timeZone, now, me)} {...(onPress && { onPress })} />
        </CardPart>
      </View>
    );
  };
  return (
    <NewGroups>
      <BackPage
        title={head.title}
        subtitle={head.subtitle}
        parent={{ label: t("customers.title"), href: customersRoute }}
        backEnd={onEdit ? <RowButton onPress={onEdit}>{t("customers.edit")}</RowButton> : null}
        footer={
          newJob ? (
            <PageFooter isFloating bottomInset={bottom}>
              {newJob}
            </PageFooter>
          ) : undefined
        }
      >
        {/* Each job is an item, so only the ones near the screen are drawn (B600). */}
        <FlatList
          style={styles.list}
          data={isJobs ? customerJobs(items) : []}
          keyExtractor={({ job }) => job.id}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: (newJob ? 0 : bottom) + tokens.space[6] },
          ]}
          ListHeaderComponent={
            <View style={styles.top}>
              {isStale ? <FormNote announce>{t("customers.stale")}</FormNote> : null}
              <ActionTiles actions={tiles} />
              {hasFailed ? <FormNote tone="error">{t("customers.openFailed")}</FormNote> : null}
              <DayNumbers items={head.numbers} />
              <Segmented
                isRound
                label={t("customers.look.tabs")}
                options={[
                  { value: "jobs", label: head.jobsTab },
                  { value: "about", label: t("customers.look.tab.about") },
                ]}
                value={tab}
                onValueChange={setTab}
              />
            </View>
          }
          ListEmptyComponent={
            <View style={styles.nextCard}>
              {isJobs ? (
                <JobsNote isInTab state={jobs.state} onRetry={() => void query.refetch()} />
              ) : (
                <About customer={customer} facts={head.facts} />
              )}
            </View>
          }
          renderItem={row}
          onEndReached={() => {
            if (isJobs && query.hasNextPage && !query.isFetchingNextPage) {
              void query.fetchNextPage();
            }
          }}
          ListFooterComponent={
            isJobs && query.isFetchNextPageError ? (
              <RetryLine
                text={t("customers.moreFailed")}
                onRetry={() => void query.fetchNextPage()}
              />
            ) : undefined
          }
        />
      </BackPage>
    </NewGroups>
  );
}

/** Where a press on a job goes, the same as on Jobs; undefined when it opens nothing for this person. */
function useOpenJob(businessId: string) {
  const signedIn = useSignedIn();
  return (job: CustomerJob["job"]) => {
    if (!signedIn) return undefined;
    const { businesses, userId } = signedIn;
    const me = { userId, jobRoute };
    const route = jobRowRoute(job, businesses[businessId] ?? [], businessId, me);
    return route ? () => router.push(route) : undefined;
  };
}

/** Their number and address, copied by a press, then the rest we know. */
function About({
  customer,
  facts,
}: {
  customer: CustomerCard;
  facts: ReturnType<typeof customerHead>["facts"];
}) {
  return (
    <View style={styles.parts}>
      <CopyCard phone={customer.phone} address={customer.lastAddress} />
      {facts.length > 0 ? (
        <GroupCard title={t("customers.look.about")}>
          {facts.map(({ id, label, value }) => (
            <InfoRow key={id} label={label} value={value} />
          ))}
        </GroupCard>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Out to the page's edges: the rows fade under the button there too.
  list: { marginHorizontal: -tokens.space[4] },
  content: { paddingHorizontal: tokens.space[4] },
  top: { gap: tokens.space[3] },
  nextCard: { paddingTop: tokens.space[5] },
  parts: { gap: tokens.space[5] },
});
