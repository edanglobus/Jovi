// One customer (B507, design/v4/calendar-customers/phone-customer.png): reach them, a new job for
// them, what they spent, and their jobs. Words in ../customers.ts, reads in ../customers-read.ts.
import { type CustomerCard, tokens } from "@jovi/shared";
import { Button, FormNote, GroupCard, TabPage, TextLink } from "@jovi/ui";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { newJobRoute } from "../../new-job";
import { backOr } from "../../shell";
import { CustomerContact } from "../components/CustomerContact";
import { CustomersNote } from "../components/CustomersNote";
import { Fact, FactNumbers } from "../components/Facts";
import { JobsCard } from "../components/JobsCard";
import { customerFacts, mayIn, newJobButtonLabel, showNewJobButton } from "../customers";
import { useCustomer } from "../hooks/use-customer";
import { customersRoute, editCustomerRoute } from "../routes";

type Businesses = Readonly<Record<string, readonly string[]>>;
type Ids = { businessId: string; customerId: string };

export function CustomerScreen({ businessId, customerId }: Ids) {
  const signedIn = useSignedIn();
  if (!signedIn || !mayIn(signedIn.businesses, businessId, "customer.view")) return <Refused />;
  return (
    <Customer
      key={signedIn.userId}
      businessId={businessId}
      customerId={customerId}
      businesses={signedIn.businesses}
    />
  );
}

type PageProps = { title: string; subtitle?: string; onEdit?: (() => void) | null };

function Page({ title, subtitle, onEdit, children }: PageProps & { children: ReactNode }) {
  const { top } = useSafeAreaInsets();
  return (
    <TabPage
      title={title}
      {...(subtitle && { subtitle })}
      back={{ label: t("customers.title"), onPress: () => backOr(customersRoute) }}
      end={onEdit ? <TextLink onPress={onEdit}>{t("customers.edit")}</TextLink> : null}
      topInset={top}
    >
      {children}
    </TabPage>
  );
}

const Refused = () => (
  <Page title={t("customers.one")}>
    <FormNote announce>{t("customers.refused")}</FormNote>
  </Page>
);

function Customer({ businessId, customerId, businesses }: Ids & { businesses: Businesses }) {
  const { bottom } = useSafeAreaInsets();
  const read = useCustomer(businessId, customerId);
  const { refused, state, customer, isStale, jobs, timeZone, readAgain } = read;
  if (refused) return <Refused />;
  if (!customer) {
    return (
      <Page title={t("customers.one")}>
        <CustomersNote state={state === "ready" ? "failed" : state} onRetry={readAgain} />
      </Page>
    );
  }
  const facts = customerFacts(customer, timeZone, new Date());
  const edit = () => router.push(editCustomerRoute(businessId, customerId));
  return (
    <Page
      title={facts.title}
      subtitle={facts.since}
      onEdit={mayIn(businesses, businessId, "customer.edit") ? edit : null}
    >
      {/* A list, so its end asks for the next jobs. */}
      <FlatList
        style={styles.list}
        data={["jobs"]}
        keyExtractor={(key) => key}
        contentContainerStyle={[styles.content, { paddingBottom: bottom + tokens.space[6] }]}
        ListHeaderComponent={
          <View style={styles.top}>
            {isStale ? <FormNote announce>{t("customers.stale")}</FormNote> : null}
            <CustomerContact {...customer} />
            {showNewJobButton(businesses, businessId) ? <NewJob customer={customer} /> : null}
            <GroupCard>
              <FactNumbers items={facts.numbers} />
              {facts.contacts.map((contact) => (
                <Fact key={contact.label} {...contact} />
              ))}
              {facts.properties.map(({ id, ...property }) => (
                <Fact key={id} {...property} />
              ))}
            </GroupCard>
          </View>
        }
        renderItem={() => <JobsCard jobs={jobs} timeZone={timeZone} />}
        onEndReached={() => {
          const { hasNextPage, isFetchingNextPage, fetchNextPage } = jobs.query;
          if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
        }}
      />
    </Page>
  );
}

function NewJob({ customer }: { customer: CustomerCard }) {
  return (
    <Button icon="plus" onPress={() => router.push(newJobRoute(customer.businessId, customer))}>
      {newJobButtonLabel(customer.name)}
    </Button>
  );
}

const styles = StyleSheet.create({
  // Out to the page's edges, so a card keeps its shadow.
  list: { marginHorizontal: -tokens.space[4] },
  content: { gap: tokens.space[4], paddingHorizontal: tokens.space[4] },
  top: { gap: tokens.space[4] },
});
