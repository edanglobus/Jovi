// HTTP side of large job-list exports on the queue (B173): queue one, then read it and its
// short link. Spec: agent-os/specs/2026-12-20-1910-large-export-queue
import { getExport as getExportRoute, queueJobsExport as queueJobsExportRoute } from "@jovi/shared";
import type { Context, Hono } from "hono";
import { AppError, conflict, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, type Caller, mountRoute } from "../../../../platform/http";
import type { ExportStorageFailed, getExport } from "../../application/get-export";
import type { queueJobsExport } from "../../application/queue-jobs-export";
import { tooLarge } from "./export.routes";

export interface ExportQueueRouteDeps {
  queueJobsExport: ReturnType<typeof queueJobsExport>;
  getExport: ReturnType<typeof getExport>;
}

/** Step and status only (no url or token), so the error log says which Storage call failed. */
class ExportSignFailed extends Error {
  override readonly name = "ExportSignFailed";
  constructor({ reason, step, status }: ExportStorageFailed["storage"]) {
    super(`Storage ${step} ${reason}${status === undefined ? "" : ` (${status})`}`);
  }
}

/** Refused answers 404 like an export we can't find (and is logged); down answers 503. */
function storageError(c: Context<AppEnv>, { storage }: ExportStorageFailed): AppError {
  if (storage.reason === "refused") {
    c.get("logger").warn("storage refused a link", { step: storage.step, status: storage.status });
    return notFound("not_found", "Not found");
  }
  return new AppError({
    kind: "unavailable",
    code: "storage_unavailable",
    message: "Files could not be reached. Try again in a moment",
    cause: new ExportSignFailed(storage),
  });
}

/** The auth middleware always sets it; without it no link can be signed as the caller. */
function tokenOf(caller: Caller): string {
  if (!caller.accessToken) {
    throw new AppError({
      kind: "internal",
      code: "internal_error",
      message: "Something went wrong",
      cause: new Error("The caller has no access token to sign Storage links with"),
    });
  }
  return caller.accessToken;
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
      tokenOf(caller),
      query.businessId,
      params.exportId,
    );
    if (result.ok) return result.value;
    if (result.error === "not_found") throw notFound("not_found", "Not found");
    throw storageError(c, result);
  });
}
