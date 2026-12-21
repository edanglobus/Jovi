// HTTP side of files (spec 2026-12-15-1030-storage-base). The phone sends file bytes straight
// to Storage; these routes only check rights, keep the row and sign links.
import {
  finishAttachmentUpload,
  getAttachmentLink,
  getJobClosePhoto,
  listJobAttachments,
  startAttachmentUpload,
} from "@jovi/shared";
import type { Context, Hono } from "hono";
import {
  AppError,
  conflict,
  notFound,
  rateLimited,
  validationFailed,
} from "../../../../platform/errors";
import type { Caller } from "../../../../platform/http";
import { type AppEnv, assertCan, assertMember, mountRoute } from "../../../../platform/http";
import { type RateLimits, retryAfterSeconds } from "../../../../platform/rate-limit";
import type { closePhoto } from "../../application/close-photo";
import type { finishUpload } from "../../application/finish-upload";
import {
  ATTACHMENT_RETRIES_PER_ID,
  ATTACHMENT_START_WINDOW_MS,
  ATTACHMENT_STARTS_PER_USER,
} from "../../application/limits";
import type { listJobFiles } from "../../application/list-job-files";
import type { SignFailure, StorageFailed } from "../../application/ports";
import type { readLink } from "../../application/read-link";
import type { startUpload } from "../../application/start-upload";

export interface FileRouteDeps {
  startUpload: ReturnType<typeof startUpload>;
  finishUpload: ReturnType<typeof finishUpload>;
  readLink: ReturnType<typeof readLink>;
  listJobFiles: ReturnType<typeof listJobFiles>;
  closePhoto: ReturnType<typeof closePhoto>;
  /** Shared by every API instance (B178). */
  rateLimits: RateLimits;
}

const noFile = () => notFound("not_found", "Not found");

/** Step and status only (no url or token), so the error log says which Storage call failed. */
class StorageSignFailed extends Error {
  override readonly name = "StorageSignFailed";
  constructor({ reason, step, status }: SignFailure) {
    super(`Storage ${step} ${reason}${status === undefined ? "" : ` (${status})`}`);
  }
}

/**
 * Refused answers 404 like a file we can't find, but a wrong key would refuse every link, so it
 * is logged. Down answers 503; the cause keeps the step and status for the error log.
 */
function storageError(c: Context<AppEnv>, { storage }: StorageFailed): AppError {
  if (storage.reason === "refused") {
    c.get("logger").warn("storage refused a link", { step: storage.step, status: storage.status });
    return noFile();
  }
  return new AppError({
    kind: "unavailable",
    code: "storage_unavailable",
    message: "Files could not be reached. Try again in a moment",
    cause: new StorageSignFailed(storage),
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

/** A separate code from rate_limited, so the phone finishes its outbox rather than waits. */
const tooManyPending = (limit: "attachment_pending_per_job" | "attachment_pending_per_user") =>
  new AppError({
    kind: "rate_limited",
    code: "too_many_pending_files",
    message: "Finish the files you started first, then try again",
    limit,
  });

/**
 * B223: a new id spends one of the person's starts and is marked seen for the window. An id this
 * person already started in the window is a retry: no start spent, its own small cap. One `take`
 * decides new or retry, so two instances can't both count one id as new.
 */
async function takeStart(rateLimits: RateLimits, userId: string, attachmentId: string) {
  const windowMs = ATTACHMENT_START_WINDOW_MS;
  const idKey = `${userId}:${attachmentId}`;
  const full = await rateLimits.take([
    { name: "attachment_start_id", key: idKey, limit: 1, windowMs },
    { name: "attachment_start_per_user", key: userId, limit: ATTACHMENT_STARTS_PER_USER, windowMs },
  ]);
  if (!full) return;
  if (full.name !== "attachment_start_id") {
    throw rateLimited(full.name, retryAfterSeconds(full.waitMs));
  }
  const retryFull = await rateLimits.take([
    { name: "attachment_start_retry", key: idKey, limit: ATTACHMENT_RETRIES_PER_ID, windowMs },
  ]);
  if (retryFull) throw rateLimited(retryFull.name, retryAfterSeconds(retryFull.waitMs));
}

export function mountFileRoutes(app: Hono<AppEnv>, deps: FileRouteDeps) {
  mountRoute(app, startAttachmentUpload, async ({ caller, body, c }) => {
    assertCan(caller, body.businessId, "job.update_status");
    // A refused call never reaches the database (B202). Shared by every instance (B178); the
    // pending cap in files.start_upload is the hard net.
    await takeStart(deps.rateLimits, caller.userId, body.id);
    const result = await deps.startUpload(caller.userId, tokenOf(caller), body);
    if (result.ok) return result.value;
    switch (result.error) {
      case "bad_type":
        throw validationFailed([
          { path: "mimeType", message: "This file type is not allowed for this kind" },
        ]);
      case "too_big":
        throw validationFailed([{ path: "sizeBytes", message: "This file is too big" }]);
      case "taken":
        throw conflict("attachment_id_taken", "This file id is already used");
      case "not_found":
        throw noFile();
      case "too_many_pending_job":
        throw tooManyPending("attachment_pending_per_job");
      case "too_many_pending_user":
        throw tooManyPending("attachment_pending_per_user");
      case "storage_refused":
      case "storage_unavailable":
        throw storageError(c, result);
    }
  });
  mountRoute(app, finishAttachmentUpload, async ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "job.update_status");
    const result = await deps.finishUpload(caller.userId, body.businessId, params.attachmentId);
    if (result.ok) return { attachment: result.value };
    if (result.error === "missing") throw conflict("file_missing", "Upload the file first");
    throw noFile();
  });
  // signed_in: "see jobs" is all or own only (8.6), which no single key holds; the database
  // checks it live (http-contract.md, third exception).
  mountRoute(app, getAttachmentLink, async ({ caller, params, query, c }) => {
    assertMember(caller, query.businessId);
    const result = await deps.readLink(
      caller.userId,
      tokenOf(caller),
      query.businessId,
      params.attachmentId,
    );
    if (result.ok) return result.value;
    if (result.error === "not_found") throw noFile();
    throw storageError(c, result);
  });
  mountRoute(app, listJobAttachments, async ({ caller, params, query }) => {
    assertMember(caller, query.businessId);
    const result = await deps.listJobFiles(caller.userId, { ...query, jobId: params.jobId });
    if (result.ok) return result.value;
    if (result.error === "bad_cursor")
      throw validationFailed([{ path: "cursor", message: "This cursor is not from this list" }]);
    throw noFile();
  });
  // signed_in for the same reason as getAttachmentLink; jobs.file_access is asked live (B314).
  mountRoute(app, getJobClosePhoto, async ({ caller, params, query, c }) => {
    assertMember(caller, query.businessId);
    const result = await deps.closePhoto(
      caller.userId,
      tokenOf(caller),
      query.businessId,
      params.jobId,
    );
    if (result.ok) return { photo: result.value };
    if (result.error === "not_found") throw noFile();
    throw storageError(c, result);
  });
}
