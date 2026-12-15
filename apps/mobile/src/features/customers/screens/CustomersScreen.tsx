// Customers list (design Customers list / Default and Empty): title, "N customers", search by
// name, phone or address, rows newest first; more load at the end of the list.
import type { CustomerListItem } from "@jovi/shared";
import { colors, IconButton, radius, space, textStyles } from "@jovi/ui";
import { useRouter } from "expo-router";
import { useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { CustomerRow } from "../components/CustomerRow";
import { SearchBox } from "../components/SearchBox";
import { StateView } from "../components/StateView";
import { customersEmptyText, searchTerm } from "../customers";
import { useCustomers } from "../hooks/use-customers";

export function CustomersScreen({
  onOpenCustomer,
}: {
  onOpenCustomer: (businessId: string, customerId: string) => void;
}) {
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const q = searchTerm(typed);
  const { query, state, items, total } = useCustomers(q);

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <IconButton
          icon="chevron-back"
          accessibilityLabel={t("customers.back")}
          onPress={() => router.back()}
        />
        <Text accessibilityRole="header" style={styles.title}>
          {t("customers.title")}
        </Text>
        {state === "ready" && items.length > 0 ? (
          <Text style={styles.muted}>{t("customers.count", { count: total })}</Text>
        ) : null}
        <SearchBox value={typed} onChange={setTyped} />
      </View>
      {state === "ready" ? (
        <FlatList<CustomerListItem>
          data={items}
          keyExtractor={(item) => `${item.businessId}.${item.id}`}
          contentContainerStyle={styles.content}
          renderItem={({ item, index }) => (
            <View
              style={[
                styles.rowWrap,
                index === 0 && styles.first,
                index === items.length - 1 && styles.last,
              ]}
            >
              <CustomerRow item={item} onOpen={() => onOpenCustomer(item.businessId, item.id)} />
            </View>
          )}
          onEndReached={() => {
            if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
          }}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>{customersEmptyText(q)}</Text>
              <Text style={styles.emptyBody}>{t("customers.emptyBody")}</Text>
            </View>
          }
        />
      ) : (
        <View style={styles.content}>
          <StateView state={state} onRetry={() => void query.refetch()} />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { gap: space.md, paddingHorizontal: space.lg, paddingTop: space.md },
  title: { ...textStyles.largeTitle, color: colors.ink },
  muted: { ...textStyles.callout, color: colors.inkMuted },
  content: { padding: space.lg },
  rowWrap: {
    backgroundColor: colors.surface,
    borderColor: colors.separator,
    borderStartWidth: 1,
    borderEndWidth: 1,
    borderBottomWidth: 1,
  },
  first: { borderTopWidth: 1, borderTopStartRadius: radius.lg, borderTopEndRadius: radius.lg },
  last: { borderBottomStartRadius: radius.lg, borderBottomEndRadius: radius.lg },
  empty: { alignItems: "center", gap: space.sm, paddingTop: space.xxxl },
  emptyTitle: { ...textStyles.headline, color: colors.ink, textAlign: "center" },
  emptyBody: { ...textStyles.callout, color: colors.inkMuted, textAlign: "center" },
});
