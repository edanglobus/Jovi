// The notifications panel's data: the first page of the list, each export row's export, and
// Download (a fresh short-lived link, opened at once, then the row is marked read). B303.
import { type ClientListedNotification, codeOf, isGoneCode } from "@jovi/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useBusinesses } from "../../auth";
import { downloadLink, viewAllBusiness } from "../../ui";
import { markRead, readExport, readNotifications } from "../api";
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
  const query = useQuery({
    queryKey: LIST_KEY,
    queryFn: readNotifications,
    enabled: open,
    staleTime: 0,
  });
  const items = query.data?.items ?? [];
  return {
    state: panelState({ isPending: query.isPending, isError: query.isError, count: items.length }),
    items,
    onRetry: () => {
      void query.refetch();
    },
  };
}

/** One row: its words, and for an export row its export's state and Download. */
export function useNotificationRow(item: ClientListedNotification) {
  const client = useQueryClient();
  const shownBusiness = viewAllBusiness(useBusinesses());
  const exportId = exportOf(item);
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
  const view: RowView =
    exportId === null
      ? plainRow(item)
      : exportRow({
          saved: read.data,
          errorCode: read.error ? (codeOf(read.error) ?? "internal") : null,
          noFile: download.data === "no_file",
        });
  return {
    ...view,
    href: rowHref(item, shownBusiness),
    onRead,
    // A failed read already says it couldn't get the file: say it once.
    downloadFailed: download.isError && !read.isError,
    downloading: download.isPending,
    onDownload: () => {
      if (!download.isPending) download.mutate();
    },
  };
}
