// HTTP side of large job-list exports on the queue (B173): queue one, then read it and its
// short link. Spec: agent-os/specs/2026-12-20-1910-large-export-queue
import { getExport as getExportRoute, queueJobsExport as queueJobsExportRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { AppError, conflict, notFound } from "../../../../platform/errors";
import {
  type AppEnv,
  accessTokenOf,
  assertCan,
  mountRoute,
  storageLinkError,
} from "../../../../platform/http";
import type { getExport } from "../../application/get-export";
import type { queueJobsExport } from "../../application/queue-jobs-export";
import { tooLarge } from "./export.routes";

export interface ExportQueueRouteDeps {
  queueJobsExport: ReturnType<typeof queueJobsExport>;
  getExport: ReturnType<typeof getExport>;
}

export function mountExportQueueRoutes(app: Hono<AppEnv>, deps: ExportQueueRouteDeps) {
  mountRoute(app, queueJobsExportRoute, async ({ caller, body }) => {
    assertCan(caller, body.businessId, "export.run");
    const result = await deps.queueJobsExport(caller.userId, body);
    if (result.ok) return { export: result.value };
    switch (result.error) {
      case "export_too_large":
        throw tooLarge();
      case "taken":
        throw conflict("export_id_taken", "This export id is already used. Make a new one");
      case "too_many":
        throw new AppError({
          kind: "rate_limited",
          code: "too_many_exports",
          message: "Wait for an export to finish before you start another",
        });
    }
  });
  mountRoute(app, getExportRoute, async ({ caller, params, query, c }) => {
    assertCan(caller, query.businessId, "export.run");
    const result = await deps.getExport(
      caller.userId,
      accessTokenOf(caller),
      query.businessId,
      params.exportId,
    );
    if (result.ok) return result.value;
    if (result.error === "not_found") throw notFound("not_found", "Not found");
    throw storageLinkError(c, result.storage);
  });
}
