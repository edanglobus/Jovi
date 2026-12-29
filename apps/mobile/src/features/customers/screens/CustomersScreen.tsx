// The customers list (B507, design/v4/calendar-customers/phone-customers.png): how many, search, and
// a row per customer. What it says is in ../customers.ts, what it reads in ../customers-read.ts.
import { type CustomerListItem, tokens } from "@jovi/shared";
import {
  CardPart,
  FormNote,
  GroupCard,
  IconButton,
  JobRow,
  ListRow,
  NewGroups,
  themed,
} from "@jovi/ui";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { ThingCard } from "../../brand";
import { useNewJobAction } from "../../new-job";
import { createSearchBox, SearchBox } from "../../search";
import { BackPage } from "../../shell";
import { CustomersNote } from "../components/CustomersNote";
import { NoCustomers } from "../components/NoCustomers";
import { RetryLine } from "../components/RetryLine";
import { customerRow, listParts, showCustomersButton } from "../customers";
import { customerLook } from "../customers-look";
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
  const { query, refused, state, isStale, items, total, timeZones } = useCustomers(q);
  if (refused) return <Refused />;

  const isReady = state === "ready";
  // Nobody to search for: no customer at all.
  const isQuiet = isReady && items.length === 0 && q === undefined && typed === "";
  const count = items.length > 0 ? t("customers.count", { count: total }) : undefined;
  const now = new Date();
  const parts = listParts(items, timeZones, now);

  const newRow = (item: CustomerListItem, index: number) => (
    <CardPart
      {...(index === 0 && q === undefined && { title: t("customers.look.latest") })}
      titleStep="accepted"
      isFirst={index === 0}
      isLast={index === items.length - 1}
    >
      <JobRow
        {...customerLook(item, timeZones[item.businessId], now)}
        onPress={() => onOpenCustomer(item.businessId, item.id)}
      />
    </CardPart>
  );

  return (
    <Page subtitle={isQuiet ? t("customers.none") : count}>
      {/* One list for every state, so the search box keeps its keyboard while an answer loads. */}
      <FlatList
        style={styles.list}
        data={items}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: bottom + tokens.space[6] }]}
        ListHeaderComponent={
          isQuiet && !isStale ? undefined : (
            <View style={styles.top}>
              {isQuiet ? null : (
                <SearchBox
                  value={typed}
                  onChange={(text) => {
                    setTyped(text);
                    box.type(text);
                  }}
                />
              )}
              {isStale ? <FormNote announce>{t("customers.stale")}</FormNote> : null}
            </View>
          )
        }
        ListEmptyComponent={
          isReady ? (
            isQuiet ? (
              <NoCustomers />
            ) : (
              <NoMatch />
            )
          ) : (
            <CustomersNote state={state} onRetry={() => void query.refetch()} />
          )
        }
        renderItem={({ item, index }) => {
          if (isNewLook) return newRow(item, index);
          const { title, line, end } = customerRow(item, timeZones[item.businessId], now);
          const part = parts[index] ?? { isFirst: false, isLast: false };
          const onPress = () => onOpenCustomer(item.businessId, item.id);
          return (
            <View style={part.isFirst && index > 0 ? styles.nextCard : undefined}>
              <CardPart {...part}>
                <ListRow
                  title={title}
                  {...(line && { line })}
                  {...(end && { amount: end })}
                  onPress={onPress}
                />
              </CardPart>
            </View>
          );
        }}
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
        }}
        ListFooterComponent={
          <Foot query={query} hasPaid={items.some(({ spentCents }) => spentCents > 0)} />
        }
      />
    </Page>
  );
}

/** Under the last row: that the rest failed; in the new look, whose money the rows say. */
function Foot({
  query,
  hasPaid,
}: {
  query: ReturnType<typeof useCustomers>["query"];
  hasPaid: boolean;
}) {
  const styles = useStyles();
  const isNewLook = useIsNewLook();
  if (query.isFetchNextPageError) {
    return (
      <RetryLine text={t("customers.moreFailed")} onRetry={() => void query.fetchNextPage()} />
    );
  }
  if (!isNewLook || !hasPaid) return null;
  return <Text style={styles.note}>{t("customers.look.paidSoFar")}</Text>;
}

const useStyles = themed((colors) => ({
  note: {
    ...tokens.text.bodySmall,
    color: colors.text.secondary,
    paddingHorizontal: tokens.space[1],
    paddingTop: tokens.space[3],
  },
}));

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
