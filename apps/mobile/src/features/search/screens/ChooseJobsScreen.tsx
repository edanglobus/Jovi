// Several jobs at once (B943, design/v4/servlex-look, picture 07): the open jobs of the list with a box each, "Choose
// all", and a bar that gives them to one tech or cancels them. Only in the new look. Rules in ../choose.ts.
import type { BusinessActions } from "@jovi/shared";
import { tokens } from "@jovi/shared";
import {
  Button,
  FormNote,
  JobRow,
  NewGroups,
  PageFooter,
  StepGroup,
  TabPage,
  TextLink,
} from "@jovi/ui";
import { useRouter } from "expo-router";
import { useState } from "react";
import { FlatList, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { ThingCard } from "../../brand";
import { CancelJobsSheet } from "../../cancel-job";
import { jobsBusiness } from "../../job-routes";
import { ownerJobEditRoute } from "../../owner-job";
import { backOr } from "../../shell";
import { GiveJobsSheet } from "../../who-takes-it";
import { canChoose, chooseView, chosenJob, openJobs } from "../choose";
import { ChooseFooter } from "../components/ChooseFooter";
import { ListState } from "../components/ListState";
import { useJobGroups } from "../hooks/use-job-groups";
import { useJobsList } from "../hooks/use-jobs-list";
import { jobsRead } from "../jobs-read";

const stop = () => backOr("/jobs");

export function ChooseJobsScreen() {
  const signedIn = useSignedIn();
  const businessId = signedIn ? jobsBusiness(signedIn.businesses) : null;
  if (!signedIn || !businessId || !canChoose(businessId, signedIn.businesses)) return null;
  // Another person starts with nothing chosen.
  return (
    <NewGroups>
      <Choose
        key={`${signedIn.userId}/${businessId}`}
        {...{ businessId, userId: signedIn.userId, businesses: signedIn.businesses }}
      />
    </NewGroups>
  );
}

const FILTERS = openJobs();

function Choose({
  businessId,
  userId,
  businesses,
}: {
  businessId: string;
  userId: string;
  businesses: BusinessActions;
}) {
  const router = useRouter();
  const { top, bottom } = useSafeAreaInsets();
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  const [asking, setAsking] = useState<"give" | "cancel" | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const jobs = useJobsList(businessId, businesses, FILTERS);
  const { state, table, list } = jobs;
  const groups = useJobGroups(jobs, { businessId, businesses, userId, isUnpaid: false });
  const items = state === "ready" ? (table?.items ?? []) : [];
  // A job that left the list since is not chosen any more.
  const chosen = items.filter(({ id }) => ids.has(id)).map(chosenJob);
  // More pages than are on the screen: not all of them yet.
  const count = list.hasNextPage ? items.length + 1 : items.length;
  const view = chooseView(chosen, count, businessId, businesses);
  const toggle = (id: string) => {
    setSaid(null);
    setIds((now) => {
      const next = new Set(now);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };
  const chooseAll = async () => {
    setSaid(null);
    let read: Pick<typeof list, "data" | "hasNextPage" | "isError" | "fetchNextPage"> = list;
    while (read.hasNextPage && !read.isError) read = await read.fetchNextPage();
    const all = jobsRead(read.data?.pages ?? []).table?.items ?? [];
    setIds(new Set(all.map(({ id }) => id)));
  };
  const done = (text: string) => {
    setAsking(null);
    setIds(new Set());
    setSaid(text);
  };
  const [first] = chosen;
  const sheet = {
    businessId,
    jobs: chosen,
    onClose: () => setAsking(null),
    onLeft: (left: readonly string[]) => setIds(new Set(left)),
  };

  return (
    <TabPage
      title={view.title}
      back={{ label: t("search.choose.stop"), onPress: stop, isClose: true }}
      backEnd={
        items.length > 0 ? (
          <TextLink onPress={() => (view.isAll ? setIds(new Set()) : void chooseAll())}>
            {view.all}
          </TextLink>
        ) : undefined
      }
      topInset={top}
      footer={
        items.length > 0 ? (
          <PageFooter isFloating bottomInset={bottom}>
            <ChooseFooter
              view={view}
              onGive={() => setAsking("give")}
              onTime={() => first && router.push(ownerJobEditRoute(first.id, businessId))}
              onCancel={() => setAsking("cancel")}
            />
          </PageFooter>
        ) : undefined
      }
    >
      <FlatList
        data={groups}
        keyExtractor={(group) => group.id}
        contentContainerStyle={styles.content}
        ListHeaderComponent={said ? <FormNote announce>{said}</FormNote> : undefined}
        ListEmptyComponent={<Nothing state={state} refetch={jobs.refetch} />}
        onEndReached={() => {
          if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
        }}
        renderItem={({ item: { title, color, count, rows } }) => (
          <StepGroup
            {...(title !== undefined && { title })}
            color={color}
            end={count === undefined ? undefined : t("day.jobs", { count: Number(count) })}
          >
            {rows.map(({ id, look }) => (
              <JobRow key={id} {...look} checked={ids.has(id)} onPress={() => toggle(id)} />
            ))}
          </StepGroup>
        )}
      />
      {asking === "give" ? <GiveJobsSheet {...sheet} onGiven={done} /> : null}
      {asking === "cancel" ? <CancelJobsSheet {...sheet} onCanceled={done} /> : null}
    </TabPage>
  );
}

function Nothing({
  state,
  refetch,
}: {
  state: ReturnType<typeof useJobsList>["state"];
  refetch: () => void;
}) {
  if (state === "ready") return null;
  if (state !== "empty") {
    return <ListState state={state} filters={FILTERS} refetch={refetch} clear={stop} />;
  }
  return (
    <ThingCard thing="done" title={t("search.choose.empty")} body={t("search.choose.emptyLine")}>
      <Button variant="soft" onPress={stop}>
        {t("search.choose.back")}
      </Button>
    </ThingCard>
  );
}

const styles = StyleSheet.create({
  content: { gap: tokens.space[4], paddingBottom: tokens.space[8] },
});
