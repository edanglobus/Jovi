// What the files use cases need from the outside. Adapters implement these.
import type { Attachment, AttachmentKind, Result } from "@jovi/shared";

/** Where a file lives in Storage. */
export interface FileTarget {
  bucket: string;
  path: string;
}

export interface StartRequest {
  id: string;
  businessId: string;
  jobId: string;
  kind: AttachmentKind;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  /** The tech the caller saw on the job: another one now saves nothing (B577). */
  techId?: string | undefined;
}

export type StartAnswer =
  | ({ outcome: "started" } & FileTarget)
  | { outcome: "taken" | "not_found" | "job_tech_changed" }
  | { outcome: "too_many_pending"; limit: "job" | "user" };

export type FinishAnswer =
  | { outcome: "finished"; attachment: Attachment }
  | { outcome: "missing" | "not_found" };

/** Counts a saved photo for its business; the billing module does it (B684). */
export interface PhotoUses {
  take(use: { businessId: string; feature: "photos"; key: string; as: "system" }): Promise<unknown>;
}

export interface JobFilesRequest {
  businessId: string;
  jobId: string;
  after: { at: string; id: string } | null;
  rows: number;
}

/** `at` is the database's own created_at text, kept for the cursor. */
export type JobFilesAnswer = { at: string; item: Attachment }[] | null;

/** The files functions (migration 20261215103200). Each runs as the caller; rights are live. */
export interface FilesRepo {
  /** Saves a pending row, committed before any link is signed (Storage RLS reads it). */
  start(userId: string, request: StartRequest): Promise<StartAnswer>;
  finish(userId: string, businessId: string, attachmentId: string): Promise<FinishAnswer>;
  /** A ready file the caller may read, or null. */
  readTarget(userId: string, businessId: string, attachmentId: string): Promise<FileTarget | null>;
  /** Ready files of the job, oldest first; null when the caller can't read the job. */
  jobFiles(userId: string, request: JobFilesRequest): Promise<JobFilesAnswer>;
  /** The job's newest ready photo (B314); `none` if it has none, null if the job is not readable. */
  closePhoto(userId: string, businessId: string, jobId: string): Promise<ClosePhotoAnswer>;
}

/** takenBy: the uploader's name, null when not a member now. */
export type ClosePhotoAnswer =
  | (FileTarget & { id: string; takenAt: string; takenBy: string | null })
  | "none"
  | null;

export interface SignedLink {
  url: string;
  expiresAt: string;
}

/**
 * Why Storage did not sign. refused: Storage said no (answered as not found). unavailable: try
 * again. Only the step and status, never a url, token or answer body, so it is safe to log.
 */
export interface SignFailure {
  reason: "refused" | "unavailable";
  step: string;
  status: number | undefined;
}
export type Signed = { ok: true; link: SignedLink } | { ok: false; failure: SignFailure };

/** An upload link can also fail because Storage has the file already (B500). */
export type UploadFailure =
  | SignFailure
  | { reason: "already_there"; step: string; status: number | undefined };
export type SignedUpload = { ok: true; link: SignedLink } | { ok: false; failure: UploadFailure };

/** A use case's answer when Storage did not sign: the route logs `storage` and picks the code. */
export interface StorageFailed {
  ok: false;
  error: "storage_refused" | "storage_unavailable";
  storage: SignFailure;
}

/** `already_there` is a refusal like any other, unless the use case answered it before (photos do). */
export const storageFailed = ({ reason, step, status }: UploadFailure): StorageFailed =>
  reason === "unavailable"
    ? { ok: false, error: "storage_unavailable", storage: { reason, step, status } }
    : { ok: false, error: "storage_refused", storage: { reason: "refused", step, status } };

/** Signs Storage links with the caller's own access token. */
export interface LinkSigner {
  upload(target: FileTarget, accessToken: string): Promise<SignedUpload>;
  read(target: FileTarget, accessToken: string, seconds: number): Promise<Signed>;
}

/**
 * One file the nightly cleanup removes (B174). attachmentId: the deleted row to mark, else null.
 * logoId: the ended or abandoned logo row to mark (B318), else null.
 * invoiceId: the invoice of an erased customer whose PDF it is (B410), else null.
 */
export interface StaleFile {
  bucket: string;
  path: string;
  attachmentId: string | null;
  logoId: string | null;
  invoiceId: string | null;
}

/** Deletes files with the server's key (the storage remover port). Gone paths are fine. */
export interface FileRemover {
  remove(input: { bucket: string; paths: string[]; signal?: AbortSignal }): Promise<void>;
}

/**
 * files.stale_files, files.mark_files_removed (migration 20261220174200) and
 * files.mark_logos_removed (B318), run as the system.
 */
export interface StaleFiles {
  /** Up to `max` stale files of the business, oldest first. A receipt only once deleted. */
  list(businessId: string, max: number): Promise<StaleFile[]>;
  /** Marks deleted rows whose file is gone; answers how many it marked. */
  markRemoved(businessId: string, ids: string[]): Promise<number>;
  /** Marks logo rows whose file is gone (an abandoned upload also ends); answers how many. */
  markLogosRemoved(businessId: string, ids: string[]): Promise<number>;
}

/** A logo row as the files functions answer it (B148), with where its file lives. */
export interface StoredLogo extends FileTarget {
  id: string;
  fileName: string;
  mimeType: "image/png" | "image/jpeg";
  sizeBytes: number;
  addedAt: string;
}

export interface LogoStartRequest {
  businessId: string;
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export type LogoStartAnswer =
  | ({ outcome: "started" } & FileTarget)
  | { outcome: "taken" | "not_found" };
export type LogoFinishAnswer =
  | { outcome: "finished"; logo: StoredLogo }
  | { outcome: "missing" | "not_found" };
export type LogoReadAnswer =
  | { outcome: "found"; logo: StoredLogo }
  | { outcome: "none" | "not_found" };

/** The logo functions (migration 20261221090000). Each runs as the caller but `target`. */
export interface LogosRepo {
  /** Saves a pending row, committed before any link is signed (Storage RLS reads it). */
  start(userId: string, request: LogoStartRequest): Promise<LogoStartAnswer>;
  finish(userId: string, businessId: string, logoId: string): Promise<LogoFinishAnswer>;
  current(userId: string, businessId: string): Promise<LogoReadAnswer>;
  remove(userId: string, businessId: string): Promise<"removed" | "none" | "not_found">;
  /** Run as the system for the logo link: the file while it is the ready logo, else null. */
  target(businessId: string, logoId: string): Promise<FileTarget | null>;
  /** Run as the system for an invoice PDF (B454): a replaced logo too, never a removed one. */
  forInvoice(businessId: string, logoId: string): Promise<FileTarget | null>;
}

/** Reads logos with no person's token (the LogoReader port; off: never signs). */
export interface LogoSigner {
  readonly on: boolean;
  read(target: FileTarget, seconds: number): Promise<Signed>;
  /** The file itself. Missing: Storage no longer has it. Unreadable: Storage refuses, is down or the
   * signal stops it. */
  bytes(
    target: FileTarget,
    signal: AbortSignal,
  ): Promise<Result<Uint8Array, "logo_missing" | "logo_unreadable">>;
}
