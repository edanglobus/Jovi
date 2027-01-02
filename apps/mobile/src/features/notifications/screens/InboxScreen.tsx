// The notification center (B74): one list across businesses, newest first.
import { tokens } from "@jovi/shared";
import { Badge, Button, CardPart, FormNote, ListRow, TextLink } from "@jovi/ui";
import { router } from "expo-router";
import { FlatList, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { useBusinessTimeZones } from "../../shell";
import { LoadNote } from "../components/LoadNote";
import { NothingNew } from "../components/NothingNew";
import { NotificationsPage } from "../components/NotificationsPage";
import { OffBanner } from "../components/OffBanner";
import { useExportFile } from "../hooks/use-export-file";
import { useJobsWithoutTech, useNotifications } from "../hooks/use-notifications";
import { exportOpenWords, exportTapAction, type InboxRow, inboxRows, tapAction } from "../inbox";
import { noticeParts, noticeRow, onePart } from "../notice-look";

// When a notice came: the phone's zone, as the inbox spans businesses.
const phoneZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

const titleLine = (state: string, count: number) => {
  if (state === "ready") return t("notifications.unread", { count });
  return state === "empty" ? t("notifications.nothingNew") : undefined;
};

const rowLine = ({ subtitle, time, hint }: InboxRow) =>
  [subtitle, time, hint].filter(Boolean).join(", ");

export function InboxScreen() {
  const businesses = useSignedIn()?.businesses ?? {};
  const { bottom } = useSafeAreaInsets();
  const { query, list, view, markRead, markAllRead, didMarkFail } = useNotifications();
  const isNewLook = useIsNewLook();
  const withoutTech = useJobsWithoutTech(isNewLook ? list : [], businesses);
  const now = new Date();
  const zone = phoneZone();
  const zones = useBusinessTimeZones([...new Set(list.map(({ businessId }) => businessId))]);
  const { exportReads, open } = useExportFile(list, zone);
  const { rows, unreadCount } = inboxRows(
    list,
    now,
    zone,
    exportReads,
    Object.keys(businesses).length > 1,
    zones,
    isNewLook,
  );
  // A failed open shows its words once; the next tap clears them and tries again.
  const openWords = open.data ? exportOpenWords(open.data) : null;

  /** What a press does; undefined when it would do nothing. */
  const pressOf = ({ id, notification: n, logins }: InboxRow): (() => void) | undefined => {
    if (logins) {
      return () => {
        void markAllRead(logins);
        router.push("/login-security");
      };
    }
    if (n.category === "export_ready") {
      const action = exportTapAction(n, n.exportId ? exportReads.get(n.exportId) : undefined);
      if (!action.markRead && !action.openExport) return undefined;
      return () => {
        if (action.markRead) void markRead(id);
        if (action.openExport) open.mutate(action.openExport);
        else open.reset();
      };
    }
    const action = tapAction(n, businesses);
    if (!action.markRead && !action.open) return undefined;
    return () => {
      if (action.markRead) void markRead(id);
      if (action.open) router.push(action.open);
    };
  };

  const news = list.filter(({ readAt }) => readAt === null).map(({ id }) => id);
  const newLook = {
    parent: { label: t("tabs.today"), href: "/" as const },
    end:
      news.length > 0 ? (
        <TextLink onPress={() => void markAllRead(news)}>{t("notifications.readAll")}</TextLink>
      ) : undefined,
  };
  return (
    <NotificationsPage
      title={t("notifications.title")}
      subtitle={isNewLook && unreadCount > 0 ? undefined : titleLine(view.state, unreadCount)}
      {...(isNewLook && newLook)}
    >
      <OffBanner />
      {didMarkFail ? <FormNote tone="error">{t("notifications.readAllFailed")}</FormNote> : null}
      {openWords ? <FormNote announce>{openWords}</FormNote> : null}
      <FlatList
        style={styles.list}
        data={isNewLook ? noticeParts(rows, now, withoutTech) : onePart(rows)}
        keyExtractor={({ row }) => row.id}
        contentContainerStyle={[styles.content, { paddingBottom: bottom + tokens.space[6] }]}
        ListEmptyComponent={
          <View style={styles.empty}>
            {view.state === "empty" ? <NothingNew /> : null}
            {view.state === "ready" || view.state === "empty" ? null : (
              <LoadNote state={view.state} onRetry={() => void query.refetch()} />
            )}
          </View>
        }
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
        }}
        renderItem={({ item: { row, ...part }, index }) => (
          <View style={part.isFirst && index > 0 ? styles.nextGroup : undefined}>
            <CardPart {...part}>
              {isNewLook ? (
                <ListRow
                  {...noticeRow(row, part.time)}
                  onPress={pressOf(row)}
                  {...(part.time === "needsYou" && {
                    end: <Assign row={row} markRead={markRead} />,
                  })}
                />
              ) : (
                <ListRow
                  title={row.title}
                  line={rowLine(row)}
                  end={row.unread ? <Badge tone="info">{t("notifications.new")}</Badge> : undefined}
                  onPress={pressOf(row)}
                />
              )}
            </CardPart>
          </View>
        )}
      />
    </NotificationsPage>
  );
}

/** Right from the notice to who can take its job (B958). */
function Assign({ row, markRead }: { row: InboxRow; markRead: (id: string) => Promise<void> }) {
  const { jobId, businessId } = row.notification;
  const press = () => {
    if (row.unread) void markRead(row.id);
    if (jobId) router.push({ pathname: "/who-takes-it/[jobId]", params: { jobId, businessId } });
  };
  return (
    <Button
      size="sm"
      variant="soft"
      aria-label={t("notifications.assignFor", { title: row.title })}
      onPress={press}
    >
      {t("notifications.assign")}
    </Button>
  );
}

const styles = StyleSheet.create({
  // Out to the page's edges, so a card keeps its shadow.
  list: { marginHorizontal: -tokens.space[4] },
  // No gap: it would cut the card between its rows.
  content: { paddingHorizontal: tokens.space[4] },
  nextGroup: { marginTop: tokens.space[5] },
  empty: { gap: tokens.space[4] },
});
