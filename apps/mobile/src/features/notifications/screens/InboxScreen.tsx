// The notification center (design 150:7968): one list across businesses, newest first.
import { colors, radius, space, textStyles } from "@jovi/ui";
import { useRouter } from "expo-router";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { Header } from "../components/Header";
import { NotificationRow } from "../components/NotificationRow";
import { OffBanner } from "../components/OffBanner";
import { StateBox } from "../components/StateBox";
import { useExportFile } from "../hooks/use-export-file";
import { useNotifications } from "../hooks/use-notifications";
import { exportOpenWords, exportTapAction, type InboxRow, inboxRows, tapAction } from "../inbox";

// The phone's zone: the inbox spans businesses, so no one business zone fits.
const phoneZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export function InboxScreen() {
  const router = useRouter();
  const businesses = useSignedIn()?.businesses ?? {};
  const { query, list, view, markRead } = useNotifications();
  const zone = phoneZone();
  const { exportReads, open } = useExportFile(list, zone);
  const { rows, unreadCount } = inboxRows(list, new Date(), zone, exportReads);
  // A failed open shows its words once; the next tap clears them and tries again.
  const openWords = open.data ? exportOpenWords(open.data) : null;

  const tap = ({ id, notification: n }: InboxRow) => {
    if (n.category === "export_ready") {
      const action = exportTapAction(n, n.exportId ? exportReads.get(n.exportId) : undefined);
      if (action.markRead) void markRead(id);
      if (action.openExport) open.mutate(action.openExport);
      else open.reset();
      return;
    }
    const action = tapAction(n, businesses);
    if (action.markRead) void markRead(id);
    if (action.open) router.push(action.open);
  };

  return (
    <SafeAreaView style={styles.screen}>
      <Header
        title={t("notifications.title")}
        below={view.state === "ready" ? t("notifications.unread", { count: unreadCount }) : ""}
      />
      <OffBanner />
      {openWords ? (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.notice}>
          {openWords}
        </Text>
      ) : null}
      {view.state === "ready" ? (
        <FlatList
          data={rows}
          keyExtractor={(row) => row.id}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={styles.line} />}
          onEndReached={() => {
            if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
          }}
          renderItem={({ item }) => <NotificationRow row={item} onPress={() => tap(item)} />}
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
  notice: { ...textStyles.callout, color: colors.inkMuted, marginHorizontal: space.lg },
});
