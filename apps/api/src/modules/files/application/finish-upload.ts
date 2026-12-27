// Finish a job file (B170): the database checks the object is in Storage and saves the size and
// type Storage kept. Finished again answers the same. Then the photo is counted (B684).
import { type Attachment, err, ok, type Result } from "@jovi/shared";
import { failureReason } from "../../../platform/errors";
import type { Logger } from "../../../platform/logger";
import type { FilesRepo, PhotoUses } from "./ports";

export const finishUpload =
  ({ files, uses, logger }: { files: FilesRepo; uses: PhotoUses; logger: Logger }) =>
  async (
    userId: string,
    businessId: string,
    attachmentId: string,
  ): Promise<Result<Attachment, "missing" | "not_found">> => {
    const answer = await files.finish(userId, businessId, attachmentId);
    if (answer.outcome !== "finished") return err(answer.outcome);
    // The photo is saved: no answer of the check, and no failure of it, changes that.
    await uses
      .take({ businessId, feature: "photos", key: answer.attachment.id, as: "system" })
      .catch((error: unknown) => {
        logger.warn("photo not counted", {
          businessId,
          attachmentId,
          reason: failureReason(error),
        });
      });
    return ok(answer.attachment);
  };
