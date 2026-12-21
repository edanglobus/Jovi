// The close photo of a job with a fresh short read link (B314, 8.6: short signed links only).
import { ATTACHMENT_LINK_SECONDS, type ClosePhoto, err, ok, type Result } from "@jovi/shared";
import { type FilesRepo, type LinkSigner, type StorageFailed, storageFailed } from "./ports";

export const closePhoto =
  ({ files, signer }: { files: FilesRepo; signer: LinkSigner }) =>
  async (
    userId: string,
    accessToken: string,
    businessId: string,
    jobId: string,
  ): Promise<Result<ClosePhoto | null, "not_found"> | StorageFailed> => {
    const found = await files.closePhoto(userId, businessId, jobId);
    if (found === null) return err("not_found");
    if (found === "none") return ok(null);
    const signed = await signer.read(found, accessToken, ATTACHMENT_LINK_SECONDS);
    if (!signed.ok) return storageFailed(signed.failure);
    return ok({
      attachmentId: found.id,
      url: signed.link.url,
      expiresAt: signed.link.expiresAt,
      takenAt: found.takenAt,
      takenBy: found.takenBy,
    });
  };
