// One customer (B507, design/v4/calendar-customers/phone-customer.png): reach them, a new job for
// them, what they spent, and their jobs. Words in ../customers.ts, reads in ../customers-read.ts.
import { type CustomerCard, tokens } from "@jovi/shared";
import {
  Button,
  CardPart,
  FormNote,
  GroupCard,
  ListRow,
  NewGroups,
  PageFooter,
  RowButton,
} from "@jovi/ui";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { newJobRoute } from "../../new-job";
import { BackPage } from "../../shell";
import { CustomerContact } from "../components/CustomerContact";
import { CustomersNote } from "../components/CustomersNote";
import { Fact, FactNumbers } from "../components/Facts";
import { JobsNote } from "../components/JobsNote";
import { NewCustomer } from "../components/NewCustomer";
import { RetryLine } from "../components/RetryLine";
import {
  cardJobRow,
  customerFacts,
  mayIn,
  newJobButtonLabel,
  showNewJobButton,
} from "../customers";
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

type PageProps = {
  title: string;
  subtitle?: string;
  onEdit?: (() => void) | null;
  footer?: ReactNode;
};

function Page({ title, subtitle, onEdit, footer, children }: PageProps & { children: ReactNode }) {
  const page = (
    <BackPage
      title={title}
      {...(subtitle && { subtitle })}
      parent={{ label: t("customers.title"), href: customersRoute }}
      footer={footer}
      end={onEdit ? <RowButton onPress={onEdit}>{t("customers.edit")}</RowButton> : null}
    >
      {children}
    </BackPage>
  );
  return useIsNewLook() ? <NewGroups>{page}</NewGroups> : page;
}

const Refused = () => (
  <Page title={t("customers.one")}>
    <FormNote announce>{t("customers.refused")}</FormNote>
  </Page>
);

function Customer({ businessId, customerId, businesses }: Ids & { businesses: Businesses }) {
  const { bottom } = useSafeAreaInsets();
  const read = useCustomer(businessId, customerId);
  const isNewLook = useIsNewLook();
  const { refused, state, customer, isStale, jobs, timeZone, readAgain } = read;
  if (refused) return <Refused />;
  if (!customer) {
    return (
      <Page title={t("customers.one")}>
        <CustomersNote isOne state={state === "ready" ? "failed" : state} onRetry={readAgain} />
      </Page>
    );
  }
  const edit = () => router.push(editCustomerRoute(businessId, customerId));
  const onEdit = mayIn(businesses, businessId, "customer.edit") ? edit : null;
  const hasNewJob = showNewJobButton(businesses, businessId);
  if (isNewLook) {
    return (
      <NewCustomer
        customer={customer}
        read={read}
        onEdit={onEdit}
        newJob={hasNewJob ? <NewJob customer={customer} /> : null}
      />
    );
  }
  const now = new Date();
  const facts = customerFacts(customer, timeZone, now);
  const { query, items } = jobs;
  return (
    <Page
      title={facts.title}
      subtitle={facts.since}
      onEdit={onEdit}
      footer={
        hasNewJob ? (
          <PageFooter bottomInset={bottom}>
            <NewJob customer={customer} />
          </PageFooter>
        ) : undefined
      }
    >
      {/* Each job is an item, so only the ones near the screen are drawn (B600). */}
      <FlatList
        style={styles.list}
        data={items}
        keyExtractor={(job) => job.id}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: (hasNewJob ? 0 : bottom) + tokens.space[6] },
        ]}
        ListHeaderComponent={
          <View style={styles.top}>
            {isStale ? <FormNote announce>{t("customers.stale")}</FormNote> : null}
            <CustomerContact {...customer} />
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
        ListEmptyComponent={<JobsNote state={jobs.state} onRetry={() => void query.refetch()} />}
        renderItem={({ item, index }) => (
          <CardPart
            title={index === 0 ? t("customers.jobsTitle") : undefined}
            count={index === 0 ? t("customers.newest") : undefined}
            isFirst={index === 0}
            isLast={index === items.length - 1}
          >
            <ListRow {...cardJobRow(item, timeZone, now)} />
          </CardPart>
        )}
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
        }}
        ListFooterComponent={
          query.isFetchNextPageError ? (
            <RetryLine
              text={t("customers.moreFailed")}
              onRetry={() => void query.fetchNextPage()}
            />
          ) : undefined
        }
      />
    </Page>
  );
}

function NewJob({ customer }: { customer: CustomerCard }) {
  return (
    <Button icon="plus" onPress={() => router.push(newJobRoute(customer.businessId, customer))}>
      {newJobButtonLabel(customer)}
    </Button>
  );
}

const styles = StyleSheet.create({
  // Out to the page's edges, so a card keeps its shadow.
  list: { marginHorizontal: -tokens.space[4] },
  // No gap: it would cut the card between its rows.
  content: { paddingHorizontal: tokens.space[4] },
  top: { gap: tokens.space[4], paddingBottom: tokens.space[4] },
});
