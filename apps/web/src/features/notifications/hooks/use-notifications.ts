// The notifications panel's data: the first page of the list, each export row's export, and
// Download (a fresh short-lived link, opened at once, then the row is marked read). B303.
import { codeOf, type ListedNotification } from "@jovi/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { markRead, readExport, readNotifications } from "../api";
import { downloadLink } from "../download";
import { exportOf, exportRow, NOTIFICATIONS_KEY, panelState, plainRow } from "../notifications";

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
export function useNotificationRow(item: ListedNotification) {
  const client = useQueryClient();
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
  const download = useMutation({
    mutationFn: async () => {
      const answer = await readExport(exportId as string, item.businessId);
      client.setQueryData(key, answer.export);
      if (!answer.link) return;
      downloadLink(document, answer.link.url);
      // The file is on its way: a failed mark only leaves the dot.
      if (item.readAt === null) {
        void markRead(item.id).then(
          () => client.invalidateQueries({ queryKey: LIST_KEY }),
          () => undefined,
        );
      }
    },
  });
  const view =
    exportId === null
      ? plainRow(item)
      : exportRow({
          saved: read.data,
          errorCode: read.error ? (codeOf(read.error) ?? "internal") : null,
        });
  return {
    ...view,
    downloadFailed: download.isError,
    downloading: download.isPending,
    onDownload: () => {
      if (!download.isPending) download.mutate();
    },
  };
}
