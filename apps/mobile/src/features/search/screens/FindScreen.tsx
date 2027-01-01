// Find (B934, design/v4/servlex-look/1-smart-fields.webp): one field for jobs, customers and New job. The web has the
// same (B911). Where a customer and New job open is the route's to say: those features use this one's search box.
import { type BusinessActions, type CustomerListItem, newCustomerOf } from "@jovi/shared";
import { FormNote, GroupCard, Input, JobRow, ListRow, StepGroup, space, TextLink } from "@jovi/ui";
import { type Href, useRouter } from "expo-router";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { BackPage } from "../../shell";
import { jobRoute } from "../../tech-job";
import { findCustomerRow, findJobRow, firstWithNewJob, newJobFor } from "../find-look";
import { useFind } from "../hooks/use-find";

type Props = {
  customerRoute: (businessId: string, customerId: string) => Href;
  newJobRoute: (
    businessId: string,
    customer: Pick<CustomerListItem, "name" | "lastAddress"> & { phone: string | null },
  ) => Href;
  /** Null: the person adds no jobs. */
  newJob: { label: string; onPress: () => void } | null;
};

export function FindScreen(props: Props) {
  const signedIn = useSignedIn();
  const { bottom } = useSafeAreaInsets();
  return (
    <BackPage title={t("find.title")} isTitleHidden parent={{ label: t("tabs.today"), href: "/" }}>
      {signedIn ? (
        <Find key={signedIn.userId} {...props} {...signedIn} bottom={bottom + space.xxl} />
      ) : null}
    </BackPage>
  );
}

function Find({
  businesses,
  userId,
  bottom,
  customerRoute,
  newJobRoute,
  newJob,
}: Props & { businesses: BusinessActions; userId: string; bottom: number }) {
  const router = useRouter();
  const find = useFind(businesses);
  const { typed, asked, customers } = find;
  const first = asked === null || find.isNothing ? undefined : newJobFor(customers, businesses);
  const typedJob = () => {
    const business = firstWithNewJob(businesses);
    const { address, ...customer } = newCustomerOf(typed);
    if (business) router.push(newJobRoute(business, { ...customer, lastAddress: address }));
  };
  return (
    <ScrollView
      style={styles.scroll}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingBottom: bottom }]}
    >
      <Input
        label={t("find.title")}
        hideLabel
        isMain
        icon="search"
        placeholder={t("find.placeholder")}
        value={typed}
        onChangeText={find.type}
        autoFocus
        autoCorrect={false}
        autoComplete="off"
        returnKeyType="search"
      />
      <Jobs find={find} businesses={businesses} userId={userId} />
      {find.isNothing ? <Nothing typed={typed.trim()} onNewJob={newJob && typedJob} /> : null}
      <Customers find={find} customerRoute={customerRoute} />
      <Note find={find} mayAdd={newJob !== null} />
      {newJob && !find.isNothing ? (
        <GroupCard>
          <ListRow
            isAdd
            title={
              first ? t("find.newJobFor", { name: findCustomerRow(first, "").title }) : newJob.label
            }
            onPress={
              first ? () => router.push(newJobRoute(first.businessId, first)) : newJob.onPress
            }
          />
        </GroupCard>
      ) : null}
    </ScrollView>
  );
}

type Read = { find: ReturnType<typeof useFind> };

/** What to make blue: nothing while the latest customers show. */
const typedOf = ({ asked, isNothing, typed }: Read["find"]) =>
  asked === null || isNothing ? undefined : typed;

function Jobs({
  find,
  businesses,
  userId,
}: Read & { businesses: BusinessActions; userId: string }) {
  const router = useRouter();
  const { jobs, asked, timeZones } = find;
  if (jobs.shown.length === 0) return null;
  const view = { asked: asked ?? "", now: new Date(), businesses, me: { userId, jobRoute } };
  return (
    <Group title={t("find.jobs")} more={jobs.more}>
      {jobs.shown.map((job) => {
        const { look, opens } = findJobRow(job, { ...view, timeZone: timeZones[job.businessId] });
        return (
          <JobRow
            key={job.id}
            {...look}
            typed={typedOf(find)}
            onPress={opens ? () => router.push(opens) : undefined}
          />
        );
      })}
    </Group>
  );
}

function Customers({ find, customerRoute }: Read & Pick<Props, "customerRoute">) {
  const router = useRouter();
  const { customers, isLatest, moreCustomers } = find;
  if (customers.length === 0) return null;
  return (
    <Group title={t(isLatest ? "find.latest" : "find.customers")} more={moreCustomers}>
      {customers.map((one) => (
        <JobRow
          key={one.id}
          {...findCustomerRow(one, typedOf(find) ?? "")}
          typed={typedOf(find)}
          onPress={() => router.push(customerRoute(one.businessId, one.id))}
        />
      ))}
    </Group>
  );
}

/** What was typed goes into the new job, so it isn't typed twice (B958). */
function Nothing({ typed, onNewJob }: { typed: string; onNewJob: (() => void) | null }) {
  return (
    <View aria-live="polite">
      <GroupCard title={t("find.nothingTitle", { typed })} line={t("find.nothingBody")}>
        {onNewJob ? (
          <ListRow
            isAdd
            title={t("find.newJobTyped", { typed })}
            line={t(`find.newWith.${newCustomerOf(typed).field}`)}
            onPress={onNewJob}
          />
        ) : null}
      </GroupCard>
    </View>
  );
}

/** A read that failed. */
function Note({ find, mayAdd }: Read & { mayAdd: boolean }) {
  const { problem } = find;
  if (!problem) return null;
  return (
    <View style={styles.problem}>
      <FormNote tone="error">
        {t(problem !== "offline" ? "find.failed" : mayAdd ? "find.offline" : "find.offlineOnly")}
      </FormNote>
      <TextLink onPress={find.retry}>{t("find.again")}</TextLink>
    </View>
  );
}

function Group({ title, more, children }: { title: string; more: number; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <StepGroup title={title}>{children}</StepGroup>
      {more > 0 ? <FormNote>{t("find.more", { count: more })}</FormNote> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Out to the page's edges, so a card keeps its shadow.
  scroll: { marginHorizontal: -space.lg },
  content: { gap: space.lg, paddingHorizontal: space.lg },
  group: { gap: space.sm },
  problem: { gap: space.sm, alignItems: "flex-start" },
});
