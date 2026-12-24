// The customers list (B507, design/v4/calendar-customers/phone-customers.png): how many, search, and
// a row per customer. What it says is in ../customers.ts, what it reads in ../customers-read.ts.
import type { CustomerListItem } from "@jovi/shared";
import { tokens } from "@jovi/shared";
import { FormNote, GroupCard, ListRow, TabPage } from "@jovi/ui";
import { router } from "expo-router";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { createSearchBox, SearchBox } from "../../search";
import { CustomersNote } from "../components/CustomersNote";
import { NoCustomers } from "../components/NoCustomers";
import { RetryLine } from "../components/RetryLine";
import { customerRow, customersEmptyText, showCustomersButton } from "../customers";
import { useCustomers } from "../hooks/use-customers";

type Props = { onOpenCustomer: (businessId: string, customerId: string) => void };

export function CustomersScreen({ onOpenCustomer }: Props) {
  const signedIn = useSignedIn();
  if (!signedIn || !showCustomersButton(signedIn.businesses)) return <Refused />;
  return <Customers key={signedIn.userId} onOpenCustomer={onOpenCustomer} />;
}

const backToMe = () => (router.canGoBack() ? router.back() : router.replace("/me"));

function Page({ subtitle, children }: { subtitle?: string | undefined; children: ReactNode }) {
  const { top } = useSafeAreaInsets();
  return (
    <TabPage
      title={t("customers.title")}
      {...(subtitle && { subtitle })}
      back={{ label: t("tabs.me"), onPress: backToMe }}
      topInset={top}
    >
      {children}
    </TabPage>
  );
}

const Refused = () => (
  <Page>
    <FormNote announce>{t("customers.refused")}</FormNote>
  </Page>
);

function Customers({ onOpenCustomer }: Props) {
  const { bottom } = useSafeAreaInsets();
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
  const row = (item: CustomerListItem) => {
    const { title, line, end } = customerRow(item, timeZones[item.businessId], now);
    return (
      <ListRow
        key={item.id}
        title={title}
        {...(line && { line })}
        amount={end}
        onPress={() => onOpenCustomer(item.businessId, item.id)}
      />
    );
  };

  return (
    <Page subtitle={isQuiet ? t("customers.none") : count}>
      {/* One list for every state, so the search box keeps its keyboard while an answer loads. */}
      <FlatList
        style={styles.list}
        // One card with every row: a card can't be cut into a list's items.
        data={items.length > 0 ? ["card"] : []}
        keyExtractor={(key) => key}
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
              <GroupCard note={customersEmptyText(q)} />
            )
          ) : (
            <CustomersNote state={state} onRetry={() => void query.refetch()} />
          )
        }
        renderItem={() => <GroupCard title={t("customers.newest")}>{items.map(row)}</GroupCard>}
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

const styles = StyleSheet.create({
  // Out to the page's edges, so a card keeps its shadow.
  list: { marginHorizontal: -tokens.space[4] },
  content: { gap: tokens.space[4], paddingHorizontal: tokens.space[4] },
  top: { gap: tokens.space[3] },
});
