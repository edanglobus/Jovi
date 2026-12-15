// Finish a job file (B170): the database checks the object is in Storage and saves the size and
// type Storage kept. Finished again answers the same.
import { type Attachment, err, ok, type Result } from "@jovi/shared";
import type { FilesRepo } from "./ports";

export const finishUpload =
  ({ files }: { files: FilesRepo }) =>
  async (
    userId: string,
    businessId: string,
    attachmentId: string,
  ): Promise<Result<Attachment, "missing" | "not_found">> => {
    const answer = await files.finish(userId, businessId, attachmentId);
    return answer.outcome === "finished" ? ok(answer.attachment) : err(answer.outcome);
  };
