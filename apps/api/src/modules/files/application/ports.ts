// What the files use cases need from the outside. Adapters implement these.
import type { Attachment, AttachmentKind } from "@jovi/shared";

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
}

export type StartAnswer =
  | ({ outcome: "started" } & FileTarget)
  | { outcome: "taken" | "not_found" };

export type FinishAnswer =
  | { outcome: "finished"; attachment: Attachment }
  | { outcome: "missing" | "not_found" };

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
}

export interface SignedLink {
  url: string;
  expiresAt: string;
}

/** refused: Storage said no (answered as not found). unavailable: try again. */
export type SignFailure = "refused" | "unavailable";
export type Signed = { ok: true; link: SignedLink } | { ok: false; error: SignFailure };

/** Signs Storage links with the caller's own access token. */
export interface LinkSigner {
  upload(target: FileTarget, accessToken: string): Promise<Signed>;
  read(target: FileTarget, accessToken: string, seconds: number): Promise<Signed>;
}
