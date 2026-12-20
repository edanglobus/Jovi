// The city, ZIP and point of a picked suggestion, for a new or edited job (B207).
// Pays Places at most once per pick (B226): the caller's pick remembered at resolve is used first,
// and no paid call is made for a job that would not save it. Checks the live right before the
// paid call (B29). Any failure answers null: the job still saves.
import { randomUUID } from "node:crypto";
import type { AddressPlace } from "@jovi/shared";
import { AppError } from "../../../platform/errors";
import type { Logger } from "../../../platform/logger";
import type { AddressFinder, JobCreateCheck, JobIdCheck, JobIdState, PickedPlaces } from "./ports";

/** create pays only for a job id no job has; edit only for a live job of the business. */
export type PlaceFor = { jobId: string; action: "create" | "edit" };

export type PlaceLookup = (
  userId: string,
  businessId: string,
  placeId: string,
  job: PlaceFor,
) => Promise<AddressPlace | null>;

const pays: Record<PlaceFor["action"], JobIdState> = { create: "free", edit: "here" };

/** A short reason for the log: an error code, never the message (it may hold the place). */
export const failureReason = (error: unknown): string => {
  if (error instanceof AppError) return error.code;
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && /^\w{1,40}$/.test(code) ? code : "unknown";
};

export const placeLookup =
  ({
    addresses,
    rights,
    jobIds,
    picks,
    logger,
  }: {
    addresses: AddressFinder;
    rights: JobCreateCheck;
    jobIds: JobIdCheck;
    picks: PickedPlaces;
    logger: Pick<Logger, "warn" | "error">;
  }): PlaceLookup =>
  async (userId, businessId, placeId, job) => {
    try {
      await rights.check(userId, businessId);
      // A replay, a taken id or a job not found saves no place: never pay for it.
      if ((await jobIds.state(userId, businessId, job.jobId)) !== pays[job.action]) return null;
    } catch (error) {
      // Reason only: never the place id, address or point.
      logger.warn("job place check failed", { reason: failureReason(error) });
      return null;
    }
    try {
      const remembered = await picks.find(userId, businessId, placeId);
      if (remembered) return remembered;
    } catch (error) {
      // No pick read: fall back to one paid lookup, as for a pick never remembered.
      logger.warn("job place pick not read", { reason: failureReason(error) });
    }
    // The phone's search session ended at its pick, so this lookup starts its own.
    const found = await addresses.resolve({ placeId, sessionToken: randomUUID() });
    if (!found.ok) {
      if (found.error === "not_allowed")
        logger.error("job place lookup failed", { reason: found.error });
      else logger.warn("job place lookup failed", { reason: found.error });
      return null;
    }
    if (!found.value) return null;
    const { lat, lng, city, postalCode } = found.value;
    return { lat, lng, city, postalCode };
  };
