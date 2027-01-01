// The notifications panel's data: the first page of the list, each export row's export, and
// Download (a fresh short-lived link, opened at once, then the row is marked read). B303.
import { businessesToAsk, type ClientListedNotification, codeOf, isGoneCode } from "@jovi/shared";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useBusinesses } from "../../auth";
import { useIsNewLook } from "../../new-look";
import { downloadLink, useBusinessDay } from "../../ui";
import { markRead, readExport, readJobsWithoutTech, readNotifications } from "../api";
import {
  exportOf,
  exportRow,
  NOTIFICATIONS_KEY,
  panelState,
  plainRow,
  type RowView,
  rowHref,
} from "../notifications";

const LIST_KEY = [...NOTIFICATIONS_KEY, "list"];

/** The list, read while the panel is open; Try again reads it again. */
export function useNotifications(open: boolean) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: LIST_KEY,
    queryFn: readNotifications,
    enabled: open,
    staleTime: 0,
  });
  const items = query.data?.items ?? [];
  const news = items.filter(({ readAt }) => readAt === null);
  const readAll = useMutation({
    mutationFn: async () => {
      const marks = await Promise.allSettled(news.map(({ id }) => markRead(id)));
      const failed = marks.filter(({ status }) => status === "rejected").length;
      if (failed > 0) console.warn("notifications mark all read failed", { failed });
    },
    // What didn't go through still shows as new.
    onSettled: () => client.invalidateQueries({ queryKey: LIST_KEY }),
  });
  return {
    state: panelState({ isPending: query.isPending, isError: query.isError, count: items.length }),
    items,
    onRetry: () => {
      void query.refetch();
    },
    /** Null: nothing is new. */
    readAll:
      news.length > 0
        ? () => {
            if (!readAll.isPending) readAll.mutate();
          }
        : null,
  };
}

/** Jobs of these notices that nobody has now. A read that fails only leaves the notices under their day. */
export function useJobsWithoutTech(items: readonly ClientListedNotification[]): string[] {
  const businesses = useBusinesses();
  return useQueries({
    queries: businessesToAsk(items, businesses).map((businessId) => ({
      queryKey: [...NOTIFICATIONS_KEY, "noTech", businessId],
      queryFn: () => readJobsWithoutTech(businessId),
      staleTime: 0,
    })),
    combine: (reads) => reads.flatMap(({ data }) => data ?? []),
  });
}

/** The log ins as one row: a press marks them all read. */
export function useReadLogins(logins: readonly ClientListedNotification[]) {
  const client = useQueryClient();
  return () => {
    const news = logins.filter(({ readAt }) => readAt === null);
    void Promise.allSettled(news.map(({ id }) => markRead(id))).then(() =>
      client.invalidateQueries({ queryKey: LIST_KEY }),
    );
  };
}

const MINUTE = 60_000;

/** How many of the newest page are new, for the bell; asked each minute while the tab shows. */
export function useUnread(): number {
  const { data } = useQuery({
    queryKey: LIST_KEY,
    queryFn: readNotifications,
    refetchInterval: MINUTE,
    staleTime: 0,
    // The panel says what went wrong; the bell only has nothing to count.
    retry: false,
  });
  return data?.items.filter(({ readAt }) => readAt === null).length ?? 0;
}

/** One row: its words, and for an export row its export's state and Download. */
export function useNotificationRow(item: ClientListedNotification) {
  const client = useQueryClient();
  const businesses = useBusinesses();
  const exportId = exportOf(item);
  const day = useBusinessDay(item.job?.scheduledAt ? item.businessId : null);
  // The row's own business: an export is read only where it was made (B173).
  const key = [...NOTIFICATIONS_KEY, "export", item.businessId, exportId];
  const read = useQuery({
    queryKey: key,
    // Only the export: the link is read again on Download, never kept.
    queryFn: async () => (await readExport(exportId as string, item.businessId)).export,
    enabled: exportId !== null,
    staleTime: 0,
  });
  // The file or the job is on its way: a failed mark only leaves the dot. Logged by id, never the link.
  const onRead = () => {
    if (item.readAt !== null) return;
    void markRead(item.id).then(
      () => client.invalidateQueries({ queryKey: LIST_KEY }),
      () => console.warn("notification mark read failed", { notificationId: item.id }),
    );
  };
  const download = useMutation({
    mutationFn: async (): Promise<"started" | "no_file"> => {
      const answer = await readExport(exportId as string, item.businessId);
      client.setQueryData(key, answer.export);
      // Expired or gone since the row was read: the row shows it instead of a dead Download.
      if (!answer.link) return "no_file";
      downloadLink(document, answer.link.url);
      onRead();
      return "started";
    },
    // The row says it is gone once its own read is refused too; until then it is still downloading.
    onError: (error) =>
      isGoneCode(codeOf(error)) ? client.invalidateQueries({ queryKey: key }) : undefined,
  });
  const isNewLook = useIsNewLook();
  const view: RowView =
    exportId === null
      ? plainRow(item, Object.keys(businesses).length > 1, day.timeZone, isNewLook)
      : exportRow({
          saved: read.data,
          errorCode: read.error ? (codeOf(read.error) ?? "internal") : null,
          noFile: download.data === "no_file",
        });
  return {
    ...view,
    href: rowHref(item, businesses),
    onRead,
    // A failed read already says it couldn't get the file: say it once.
    downloadFailed: download.isError && !read.isError,
    downloading: download.isPending,
    onDownload: () => {
      if (!download.isPending) download.mutate();
    },
  };
}
