// export_ready rows (B302): read each row's saved export for its words, and open the file on a
// tap with a fresh short-lived link. Always the row's own business, never the active one.
import { type ClientListedNotification, type ExportWithLink, getExport } from "@jovi/shared";
import { useMutation, useQueries, useQueryClient } from "@tanstack/react-query";
import { api, valueOrThrow } from "../../auth";
import { shareDeviceNow } from "../../shell";
import {
  type ExportRead,
  type ExportReads,
  type ExportRow,
  exportReadOf,
  exportReadRequest,
  openExportFile,
} from "../inbox";

async function readExport(n: ClientListedNotification): Promise<ExportWithLink> {
  const request = exportReadRequest(n);
  if (!request) throw new Error("not an export row");
  return valueOrThrow(await api.call(getExport, request));
}

// 404 and 403 are answers (the file is gone), so they are kept instead of thrown.
async function exportRead(n: ClientListedNotification): Promise<ExportRead> {
  try {
    return { kind: "found", export: (await readExport(n)).export };
  } catch (error) {
    const gone = exportReadOf(error);
    if (gone) return gone;
    throw error;
  }
}

const exportKey = (n: ClientListedNotification) => ["export", n.businessId, n.exportId] as const;

export function useExportFile(list: readonly ClientListedNotification[], timeZone: string) {
  const queryClient = useQueryClient();
  const rows = list.filter((n) => exportReadRequest(n) !== null);
  const reads = useQueries({
    queries: rows.map((n) => ({
      queryKey: exportKey(n),
      queryFn: () => exportRead(n),
      retry: false,
    })),
  });
  const byId = new Map<string, ExportRead>();
  rows.forEach((n, i) => {
    const data = reads[i]?.data;
    if (n.exportId !== null && data) byId.set(n.exportId, data);
  });
  const exportReads: ExportReads = byId;

  const open = useMutation({
    mutationFn: (n: ExportRow) =>
      openExportFile({
        exportId: n.exportId,
        read: () => readExport(n),
        // The tap's answer is the newest: the row's words follow it (expired, gone).
        remember: (read) => queryClient.setQueryData(exportKey(n), read),
        // Asked before the read: an answer that lands after this person left shares nothing.
        device: shareDeviceNow(),
        timeZone,
        log: (message, data) => console.warn(message, data),
      }),
  });
  return { exportReads, open };
}
