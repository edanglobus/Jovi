// The cleanup handler's own guard on `invoices` paths, whatever the database answers.
// Spec: agent-os/specs/2026-12-22-2107-invoice-pdf-email
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createLogger } from "../../../platform/logger";
import { cleanStorage } from "./clean-storage";

describe("files.clean_storage, invoices", () => {
  it("Given an `invoices` file with no invoice id, another business's folder or another path, when the cleanup runs, then it is never passed to remove and counts as skipped", async () => {
    const businessId = randomUUID();
    const invoiceId = randomUUID();
    const row = (path: string, id: string | null) => ({
      bucket: "invoices",
      path,
      attachmentId: null,
      logoId: null,
      invoiceId: id,
    });
    const good = row(`${businessId}/${invoiceId}.pdf`, invoiceId);
    const bad = [
      row(`${businessId}/${randomUUID()}.pdf`, null),
      row(`${randomUUID()}/${invoiceId}.pdf`, invoiceId),
      row(`${businessId}/old/${invoiceId}.pdf`, invoiceId),
      row(`${businessId}/${invoiceId}`, invoiceId),
    ];
    const removed: string[] = [];
    const lines: string[] = [];
    let asked = 0;
    const run = cleanStorage({
      staleFiles: {
        list: async () => (asked++ === 0 ? [good, ...bad] : []),
        markRemoved: async () => 0,
        markLogosRemoved: async () => 0,
      },
      storage: {
        remove: async ({ paths }) => {
          removed.push(...paths);
        },
      },
      logger: createLogger("debug", {}, (line) => lines.push(line)),
    });

    await run(
      { id: randomUUID(), businessId, kind: "files.clean_storage", payload: {}, tries: 1 },
      { signal: new AbortController().signal },
    );

    expect(removed).toEqual([good.path]);
    expect(lines.map((line) => JSON.parse(line).skipped)).toContain(bad.length);
  });
});
