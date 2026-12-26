// Storage port (B170). Business code depends on this interface, never on Supabase Storage.
// Links are signed with the caller's own access token, so Storage RLS checks them live too.

export interface SignedLink {
  url: string;
  expiresAt: string;
}

export interface FileStorage {
  /** A link the phone PUTs the file to. Supabase keeps it 2 hours. */
  signUpload(input: { bucket: string; path: string; accessToken: string }): Promise<SignedLink>;
  /**
   * A link to read the file for `seconds`. With `downloadName` the browser saves the file under
   * that name. The name is not signed: who holds the link can change it, but not the file.
   */
  signRead(input: {
    bucket: string;
    path: string;
    accessToken: string;
    seconds: number;
    downloadName?: string;
  }): Promise<SignedLink>;
}

/**
 * Deletes files with the server's secret key (B174). A port of its own so the request-path code
 * (FileStorage) never holds a delete with the secret key: only the nightly files.clean_storage
 * job gets one (ADR 0015).
 */
export interface StorageRemover {
  /** Deletes up to 100 files of one bucket. A path that is not there is fine. */
  remove(input: { bucket: string; paths: string[]; signal?: AbortSignal }): Promise<void>;
}

/**
 * Saves a file the API built with the server's secret key: only the queue handlers of exports
 * (B173) and invoice PDFs (B410) get it, never the routes (ADR 0015). Same path again replaces the file.
 */
export interface StorageWriter {
  put(input: {
    bucket: string;
    path: string;
    bytes: Uint8Array;
    mimeType: string;
    signal?: AbortSignal;
  }): Promise<void>;
}

/**
 * Reads business logos where no person's token exists: short read links for the logo link in
 * customer emails and the receipt page (B148), and the bytes for an invoice PDF (B454). Read only, `logos` only. The real adapter uses
 * the secret key (B318, #574); without it the reader is `off`.
 */
export interface LogoReader {
  /** False when off: no logo links are made and `/logo/{token}` answers 404. */
  readonly on: boolean;
  /** The https origin the signed links point to, for the receipt page CSP; null when off. */
  readonly origin: string | null;
  signRead(input: { bucket: string; path: string; seconds: number }): Promise<SignedLink>;
  /** The whole file, at most LOGO_MAX_BYTES. The key only signs; the file comes from the link.
   * StorageRefused with status 404: the file is gone. */
  read(input: { bucket: string; path: string; signal: AbortSignal }): Promise<Uint8Array>;
}

/** What the `logos` bucket takes. */
export const LOGO_MAX_BYTES = 2 * 1024 * 1024;

/** How long Supabase keeps a signed upload link (not settable). */
export const UPLOAD_LINK_SECONDS = 2 * 60 * 60;

/**
 * Storage said no (400, 401, 403, 404): no right, no object. Only the step and status go in the
 * message, never a token, url or answer body.
 */
export class StorageRefused extends Error {
  override readonly name = "StorageRefused";
  constructor(
    readonly step: string,
    readonly status?: number,
    /** An upload link was refused because the path already has a file (B500). */
    readonly alreadyThere = false,
  ) {
    super(`Storage ${step} refused${status === undefined ? "" : ` (${status})`}`);
  }
}

/** Storage could not be reached, or answered 5xx or junk. Try again later. */
export class StorageUnavailable extends Error {
  override readonly name = "StorageUnavailable";
  constructor(
    readonly step: string,
    readonly status?: number,
  ) {
    super(`Storage ${step} unavailable${status === undefined ? "" : ` (${status})`}`);
  }
}
