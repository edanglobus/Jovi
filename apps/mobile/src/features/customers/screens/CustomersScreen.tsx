// The customers list (B507, design/v4/calendar-customers/phone-customers.png): how many, search, and
// a row per customer. What it says is in ../customers.ts, what it reads in ../customers-read.ts.
import {
  type CustomerListItem,
  type CustomerMix,
  type CustomerOrder,
  DEFAULT_CUSTOMER_ORDER,
  noCustomerFilters,
  showsOwed,
  tokens,
} from "@jovi/shared";
import {
  Button,
  CardPart,
  FormNote,
  GroupCard,
  IconButton,
  JobRow,
  ListRow,
  NewGroups,
} from "@jovi/ui";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { ThingCard } from "../../brand";
import { useNewJobAction } from "../../new-job";
import { createSearchBox, SearchBox } from "../../search";
import { BackPage, titleLine } from "../../shell";
import { CustomerFilterSheet } from "../components/CustomerFilterSheet";
import { CustomerPills } from "../components/CustomerPills";
import { CustomersNote } from "../components/CustomersNote";
import { NoCustomers } from "../components/NoCustomers";
import { RetryLine } from "../components/RetryLine";
import { customerRow, listParts, showCustomersButton } from "../customers";
import { customerLook } from "../customers-look";
import { type FiltersView, useCustomerFilters } from "../hooks/use-customer-filters";
import { useCustomers } from "../hooks/use-customers";

type Props = { onOpenCustomer: (businessId: string, customerId: string) => void };

export function CustomersScreen({ onOpenCustomer }: Props) {
  const signedIn = useSignedIn();
  if (!signedIn || !showCustomersButton(signedIn.businesses)) return <Refused />;
  return <Customers key={signedIn.userId} onOpenCustomer={onOpenCustomer} />;
}

function Page({ subtitle, children }: { subtitle?: string | undefined; children: ReactNode }) {
  const isNewLook = useIsNewLook();
  const page = (
    <BackPage
      title={t("customers.title")}
      {...(subtitle && { subtitle })}
      parent={{ label: t("tabs.me"), href: "/me" }}
      end={isNewLook ? <AddOne /> : null}
    >
      {children}
    </BackPage>
  );
  return isNewLook ? <NewGroups>{page}</NewGroups> : page;
}

/** A customer is saved with their job, so the round "+" starts one. */
function AddOne() {
  const newJob = useNewJobAction();
  if (!newJob) return null;
  return (
    <IconButton
      look="round"
      size={44}
      icon="plus"
      accessibilityLabel={newJob.label}
      onPress={newJob.onPress}
    />
  );
}

const Refused = () => (
  <Page>
    <FormNote announce>{t("customers.refused")}</FormNote>
  </Page>
);

function Customers({ onOpenCustomer }: Props) {
  const { bottom } = useSafeAreaInsets();
  const isNewLook = useIsNewLook();
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState<string>();
  const box = useMemo(() => createSearchBox({ onQuery: setQ }), []);
  useEffect(() => () => box.stop(), [box]);
  const filters = useCustomerFilters(isNewLook);
  const [isFiltering, setIsFiltering] = useState(false);
  const { query, refused, state, isStale, hasNobody, items, total, timeZones } = useCustomers(
    q,
    filters.mix,
  );
  if (refused) return <Refused />;

  const isReady = state === "ready";
  // Nobody to search for: no customer at all. Rows of the question before say nothing of it.
  const isQuiet = isReady && hasNobody && typed === "" && !filters.isOn;
  const count = items.length > 0 ? t("customers.count", { count: total }) : undefined;
  const now = new Date();
  const parts = listParts(items, timeZones, now);

  // Whose money the rows say, over the first of them.
  const words = partWords(items, filters.mix, q);

  return (
    <Page subtitle={isQuiet ? t("customers.none") : titleLine(count, !isReady)}>
      {/* One list for every state, so the search box keeps its keyboard while an answer loads. */}
      <FlatList
        style={styles.list}
        data={items}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: bottom + tokens.space[6] }]}
        ListHeaderComponent={
          isQuiet && !isStale ? undefined : (
            <ListTop
              {...{ typed, isQuiet, isStale }}
              filters={isNewLook ? filters : null}
              onType={(text) => {
                setTyped(text);
                box.type(text);
              }}
              onFilter={() => setIsFiltering(true)}
            />
          )
        }
        ListEmptyComponent={
          isReady ? (
            isQuiet ? (
              <NoCustomers />
            ) : (
              <NoRows filters={filters} />
            )
          ) : (
            <CustomersNote state={state} onRetry={() => void query.refetch()} />
          )
        }
        renderItem={({ item, index }) => {
          if (isNewLook) {
            return (
              <NewRow
                {...{ item, index, now, onOpenCustomer }}
                words={words}
                timeZone={timeZones[item.businessId]}
                isLast={index === items.length - 1}
              />
            );
          }
          return (
            <OldRow
              {...{ item, now, onOpenCustomer }}
              timeZone={timeZones[item.businessId]}
              part={parts[index] ?? { isFirst: false, isLast: false }}
              isNextCard={index > 0}
            />
          );
        }}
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
      {isNewLook ? (
        <CustomerFilterSheet
          isOpen={isFiltering}
          filters={filters}
          count={total}
          onClose={() => setIsFiltering(false)}
        />
      ) : null}
    </Page>
  );
}

/** The search, and in the new look what the list is filtered by. */
function ListTop({
  typed,
  isQuiet,
  isStale,
  filters,
  onType,
  onFilter,
}: {
  typed: string;
  isQuiet: boolean;
  isStale: boolean;
  filters: FiltersView | null;
  onType: (text: string) => void;
  onFilter: () => void;
}) {
  return (
    <View style={styles.top}>
      {isQuiet ? null : <SearchBox value={typed} onChange={onType} />}
      {filters && !isQuiet ? <CustomerPills filters={filters} onOpen={onFilter} /> : null}
      {isStale ? <FormNote announce>{t("customers.stale")}</FormNote> : null}
    </View>
  );
}

function OldRow({
  item,
  now,
  timeZone,
  part,
  isNextCard,
  onOpenCustomer,
}: Props & {
  item: CustomerListItem;
  now: Date;
  timeZone: string | undefined;
  part: ReturnType<typeof listParts>[number];
  isNextCard: boolean;
}) {
  const { title, line, end } = customerRow(item, timeZone, now);
  return (
    <View style={part.isFirst && isNextCard ? styles.nextCard : undefined}>
      <CardPart {...part}>
        <ListRow
          title={title}
          {...(line && { line })}
          {...(end && { amount: end })}
          onPress={() => onOpenCustomer(item.businessId, item.id)}
        />
      </CardPart>
    </View>
  );
}

type PartWords = { title?: string | undefined; count?: string | undefined; hasOwed: boolean };

/** Over the first row: the sort, and whose money the rows say. While they search, no sort. */
function partWords(
  items: readonly CustomerListItem[],
  mix: CustomerMix,
  q: string | undefined,
): PartWords {
  const title = q === undefined ? listTitle(mix.order) : undefined;
  if (showsOwed(mix)) return { title, count: t("customers.filter.owesCents"), hasOwed: true };
  const hasPaid = items.some(({ spentCents }) => spentCents > 0);
  return { title, count: hasPaid ? t("customers.look.paidSoFar") : undefined, hasOwed: false };
}

function NewRow({
  item,
  index,
  isLast,
  now,
  timeZone,
  words: { title, count, hasOwed },
  onOpenCustomer,
}: Props & {
  item: CustomerListItem;
  index: number;
  isLast: boolean;
  now: Date;
  timeZone: string | undefined;
  words: PartWords;
}) {
  const isFirst = index === 0;
  return (
    <CardPart
      {...(isFirst && title && { title })}
      {...(isFirst && count && { count })}
      titleStep="accepted"
      isFirst={isFirst}
      isLast={isLast}
    >
      <JobRow
        {...customerLook(item, timeZone, now, hasOwed)}
        onPress={() => onOpenCustomer(item.businessId, item.id)}
      />
    </CardPart>
  );
}

const listTitle = (order: CustomerOrder) =>
  order === DEFAULT_CUSTOMER_ORDER ? t("customers.look.latest") : t(`customers.order.${order}`);

/** Nobody fits: the filters are the first thing to take off. */
function NoRows({ filters: { mix, isOn, onMix } }: { filters: FiltersView }) {
  if (!isOn) return <NoMatch />;
  return (
    <ThingCard
      thing="search"
      title={t("customers.filter.noFit")}
      body={t("customers.filter.noFitBody")}
    >
      <Button variant="secondary" onPress={() => onMix({ ...mix, filters: noCustomerFilters })}>
        {t("customers.filter.clear")}
      </Button>
    </ThingCard>
  );
}

function NoMatch() {
  if (!useIsNewLook()) return <GroupCard note={t("customers.noMatch")} />;
  return (
    <ThingCard thing="search" title={t("customers.noMatch")} body={t("customers.noMatchBody")} />
  );
}

const styles = StyleSheet.create({
  // Out to the page's edges, so a card keeps its shadow.
  list: { marginHorizontal: -tokens.space[4] },
  // No gap: it would cut the card between its rows.
  content: { paddingHorizontal: tokens.space[4] },
  nextCard: { paddingTop: tokens.space[4] },
  top: { gap: tokens.space[3], paddingBottom: tokens.space[4] },
});
