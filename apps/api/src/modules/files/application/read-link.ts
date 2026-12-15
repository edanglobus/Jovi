// A short read link for a finished file (B170, 8.6: files only through short signed links).
import { ATTACHMENT_LINK_SECONDS, err, ok, type Result } from "@jovi/shared";
import type { FilesRepo, LinkSigner, SignedLink } from "./ports";

export const readLink =
  ({ files, signer }: { files: FilesRepo; signer: LinkSigner }) =>
  async (
    userId: string,
    accessToken: string,
    businessId: string,
    attachmentId: string,
  ): Promise<Result<SignedLink, "not_found" | "storage_unavailable">> => {
    const target = await files.readTarget(userId, businessId, attachmentId);
    if (target === null) return err("not_found");
    const signed = await signer.read(target, accessToken, ATTACHMENT_LINK_SECONDS);
    if (signed.ok) return ok(signed.link);
    // Storage refusing a file we found is the same as not found for the caller.
    return err(signed.error === "refused" ? "not_found" : "storage_unavailable");
  };
