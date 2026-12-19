// The notification center (design 150:7968): one list across businesses, newest first.
import { colors, radius, space } from "@jovi/ui";
import { useRouter } from "expo-router";
import { FlatList, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { Header } from "../components/Header";
import { NotificationRow } from "../components/NotificationRow";
import { OffBanner } from "../components/OffBanner";
import { StateBox } from "../components/StateBox";
import { useNotifications } from "../hooks/use-notifications";
import { inboxRows, tapAction } from "../inbox";

// The phone's zone: the inbox spans businesses, so no one business zone fits.
const phoneZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export function InboxScreen() {
  const router = useRouter();
  const { query, list, view, markRead } = useNotifications();
  const { rows, unreadCount } = inboxRows(list, new Date(), phoneZone());

  return (
    <SafeAreaView style={styles.screen}>
      <Header
        title={t("notifications.title")}
        below={view.state === "ready" ? t("notifications.unread", { count: unreadCount }) : ""}
      />
      <OffBanner />
      {view.state === "ready" ? (
        <FlatList
          data={rows}
          keyExtractor={(row) => row.id}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={styles.line} />}
          onEndReached={() => {
            if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
          }}
          renderItem={({ item }) => (
            <NotificationRow
              row={item}
              onPress={() => {
                const action = tapAction(item.notification);
                if (action.markRead) void markRead(item.id);
                if (action.open) router.push(action.open);
              }}
            />
          )}
        />
      ) : (
        <StateBox state={view.state} onRetry={() => void query.refetch()} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, gap: space.lg },
  list: {
    marginHorizontal: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    overflow: "hidden",
  },
  line: { height: 1, backgroundColor: colors.separator },
});
