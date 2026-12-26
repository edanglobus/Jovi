// The business logo (B148): one ready logo per business in the private `logos` bucket. The owner
// starts it (pending row, signed upload link as the caller), the browser PUTs the bytes, finish
// makes it the logo. Customers see it through the logo link, which answers a short read link.
// Spec: agent-os/specs/2026-12-21-0730-business-logo
import {
  ATTACHMENT_LINK_SECONDS,
  type BusinessLogo,
  businessLogoFile,
  err,
  ok,
  type Result,
} from "@jovi/shared";
import {
  type LinkSigner,
  type LogoSigner,
  type LogoStartRequest,
  type LogosRepo,
  type SignedLink,
  type StorageFailed,
  type StoredLogo,
  storageFailed,
} from "./ports";

interface Deps {
  logos: LogosRepo;
  signer: LinkSigner;
}

/** The logo with a fresh read link signed as the caller. */
async function withLink(
  signer: LinkSigner,
  logo: StoredLogo,
  accessToken: string,
): Promise<Result<BusinessLogo, never> | StorageFailed> {
  const signed = await signer.read(logo, accessToken, ATTACHMENT_LINK_SECONDS);
  if (!signed.ok) return storageFailed(signed.failure);
  const { bucket: _bucket, path: _path, ...shown } = logo;
  return ok({ ...shown, url: signed.link.url, expiresAt: signed.link.expiresAt });
}

export const readLogo =
  ({ logos, signer }: Deps) =>
  async (
    userId: string,
    accessToken: string,
    businessId: string,
  ): Promise<Result<BusinessLogo | null, "not_found"> | StorageFailed> => {
    const answer = await logos.current(userId, businessId);
    if (answer.outcome !== "found") return answer.outcome === "none" ? ok(null) : err("not_found");
    return withLink(signer, answer.logo, accessToken);
  };

export const startLogo =
  ({ logos, signer }: Deps) =>
  async (
    userId: string,
    accessToken: string,
    request: LogoStartRequest,
  ): Promise<
    | Result<
        { logoId: string; upload: SignedLink & { method: "PUT" } },
        "bad_file" | "taken" | "not_found"
      >
    | StorageFailed
  > => {
    // The contract checks it too; this keeps the rule next to the use case.
    const types: readonly string[] = businessLogoFile.mimeTypes;
    if (!types.includes(request.mimeType) || request.sizeBytes > businessLogoFile.maxBytes) {
      return err("bad_file");
    }
    const started = await logos.start(userId, request);
    if (started.outcome !== "started") return err(started.outcome);
    const signed = await signer.upload(started, accessToken);
    if (!signed.ok) return storageFailed(signed.failure);
    return ok({ logoId: request.id, upload: { ...signed.link, method: "PUT" as const } });
  };

export const finishLogo =
  ({ logos, signer }: Deps) =>
  async (
    userId: string,
    accessToken: string,
    businessId: string,
    logoId: string,
  ): Promise<Result<BusinessLogo, "missing" | "not_found"> | StorageFailed> => {
    const answer = await logos.finish(userId, businessId, logoId);
    if (answer.outcome !== "finished") return err(answer.outcome);
    return withLink(signer, answer.logo, accessToken);
  };

export const removeLogo =
  ({ logos }: Pick<Deps, "logos">) =>
  async (userId: string, businessId: string): Promise<Result<null, "not_found">> => {
    const answer = await logos.remove(userId, businessId);
    return answer === "not_found" ? err("not_found") : ok(null);
  };

/**
 * The logo link (no login): a token that checked out, of the business's ready logo, answers a
 * short read link. Anything else is not found, and nothing is signed.
 */
export const openLogoLink =
  ({
    logos,
    reader,
    readToken,
  }: {
    logos: LogosRepo;
    reader: LogoSigner;
    readToken: (token: string) => { businessId: string; logoId: string } | null;
  }) =>
  async (token: string): Promise<Result<SignedLink, "not_found"> | StorageFailed> => {
    if (!reader.on) return err("not_found");
    const read = readToken(token);
    if (read === null) return err("not_found");
    const target = await logos.target(read.businessId, read.logoId);
    if (target === null) return err("not_found");
    const signed = await reader.read(target, ATTACHMENT_LINK_SECONDS);
    if (!signed.ok) return storageFailed(signed.failure);
    return ok(signed.link);
  };

/** The link and the file together: a slow Storage must not hold up the invoice. */
const INVOICE_LOGO_TIMEOUT_MS = 5_000;

/**
 * The logo for an invoice PDF (B454), read once by the queue handler, with no caller. Why it can't be
 * read is an answer, not an error: the invoice goes out without it. Only a database error throws.
 */
export const readInvoiceLogo =
  ({ logos, reader }: { logos: Pick<LogosRepo, "forInvoice">; reader: LogoSigner }) =>
  async (
    businessId: string,
    logoId: string,
    signal: AbortSignal,
  ): Promise<Result<Uint8Array, "logo_missing" | "logo_unreadable">> => {
    if (!reader.on) return err("logo_missing");
    const target = await logos.forInvoice(businessId, logoId);
    if (target === null) return err("logo_missing");
    const within = AbortSignal.any([signal, AbortSignal.timeout(INVOICE_LOGO_TIMEOUT_MS)]);
    const bytes = await reader.bytes(target, within);
    return bytes ? ok(bytes) : err("logo_unreadable");
  };
