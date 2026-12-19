// Finished files of a job, oldest first, paged (B170). No links: one link per file shown.
import { type Attachment, err, ok, type Result } from "@jovi/shared";
import { decodeCursor, pageOfRows } from "../../../platform/cursor";
import type { FilesRepo } from "./ports";

export interface JobFilesInput {
  businessId: string;
  jobId: string;
  limit: number;
  cursor?: string | undefined;
}

export const listJobFiles =
  ({ files }: { files: FilesRepo }) =>
  async (
    userId: string,
    input: JobFilesInput,
  ): Promise<
    Result<{ items: Attachment[]; nextCursor: string | null }, "bad_cursor" | "not_found">
  > => {
    const after = input.cursor === undefined ? null : decodeCursor(input.cursor);
    if (input.cursor !== undefined && after === null) return err("bad_cursor");
    // One row more than asked tells whether another page follows.
    const rows = await files.jobFiles(userId, {
      businessId: input.businessId,
      jobId: input.jobId,
      after,
      rows: input.limit + 1,
    });
    if (rows === null) return err("not_found");
    return ok(
      pageOfRows(
        rows.map(({ at, item }) => ({ at, id: item.id, value: item })),
        input.limit,
      ),
    );
  };
