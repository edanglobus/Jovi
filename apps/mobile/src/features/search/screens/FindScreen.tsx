// Find (B934, design/v4/servlex-look/1-smart-fields.webp): one field for jobs, customers and New job. The web has the
// same (B911). Where a customer and New job open is the route's to say: those features use this one's search box.
import type { BusinessActions, CustomerListItem } from "@jovi/shared";
import { FormNote, GroupCard, Input, JobRow, ListRow, StepGroup, space, TextLink } from "@jovi/ui";
import { type Href, useRouter } from "expo-router";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { ThingCard } from "../../brand";
import { BackPage } from "../../shell";
import { jobRoute } from "../../tech-job";
import { findCustomerRow, findJobRow, newJobFor } from "../find-look";
import { useFind } from "../hooks/use-find";

type Props = {
  customerRoute: (businessId: string, customerId: string) => Href;
  newJobRoute: (businessId: string, customer: CustomerListItem) => Href;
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
  const first = asked === null ? undefined : newJobFor(customers, businesses);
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
      <Customers find={find} customerRoute={customerRoute} />
      <Note find={find} mayAdd={newJob !== null} />
      {newJob ? (
        <GroupCard title={t("find.actions")}>
          <ListRow
            icon="plus"
            // A step, not a page behind it: no arrow.
            news={{ isNew: false, word: "" }}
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
const typedOf = ({ asked, typed }: Read["find"]) => (asked === null ? undefined : typed);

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
    <Group title={t(isLatest ? "customers.look.latest" : "find.customers")} more={moreCustomers}>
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

/** Nothing fits, or a read that failed. */
function Note({ find, mayAdd }: Read & { mayAdd: boolean }) {
  const { asked, isLooking, problem, jobs, customers, typed } = find;
  if (problem) {
    return (
      <View style={styles.problem}>
        <FormNote tone="error">
          {t(problem !== "offline" ? "find.failed" : mayAdd ? "find.offline" : "find.offlineOnly")}
        </FormNote>
        <TextLink onPress={find.retry}>{t("find.again")}</TextLink>
      </View>
    );
  }
  if (asked === null || isLooking || jobs.shown.length + customers.length > 0) return null;
  return (
    <View accessible aria-live="polite">
      <ThingCard
        thing="search"
        title={t("find.nothingTitle", { typed: typed.trim() })}
        body={t("find.nothingBody")}
      />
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
