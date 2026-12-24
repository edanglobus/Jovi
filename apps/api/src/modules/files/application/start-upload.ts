// Start a job file (B170): check the type and size for the kind's bucket, save the pending row,
// then sign a Storage upload link as the caller. The phone PUTs the bytes straight to Storage.
import { attachmentBucket, err, ok, type Result, storageBuckets } from "@jovi/shared";
import {
  type FilesRepo,
  type LinkSigner,
  type SignedLink,
  type StartRequest,
  type StorageFailed,
  storageFailed,
} from "./ports";

export type StartError =
  | "bad_type"
  | "too_big"
  | "not_found"
  | "taken"
  | "job_tech_changed"
  | "too_many_pending_job"
  | "too_many_pending_user";

export const startUpload =
  ({ files, signer }: { files: FilesRepo; signer: LinkSigner }) =>
  async (
    userId: string,
    accessToken: string,
    request: StartRequest,
  ): Promise<
    | Result<{ attachmentId: string; upload: SignedLink & { method: "PUT" } }, StartError>
    | StorageFailed
  > => {
    const limits = storageBuckets[attachmentBucket[request.kind]];
    if (!(limits.mimeTypes as readonly string[]).includes(request.mimeType)) return err("bad_type");
    if (request.sizeBytes > limits.maxBytes) return err("too_big");

    const started = await files.start(userId, request);
    if (started.outcome === "too_many_pending") return err(`too_many_pending_${started.limit}`);
    if (started.outcome !== "started") return err(started.outcome);
    const signed = await signer.upload(started, accessToken);
    // The same person's own pending file whose PUT landed (B500): the caller goes on to finish.
    if (!signed.ok && signed.failure.reason === "already_there") return err("taken");
    if (!signed.ok) return storageFailed(signed.failure);
    return ok({ attachmentId: request.id, upload: { ...signed.link, method: "PUT" as const } });
  };
