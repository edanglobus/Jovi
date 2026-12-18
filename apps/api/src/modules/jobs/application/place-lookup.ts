// The city, ZIP and point of a picked suggestion, for a new or edited job (B207).
// Checks the live right before the paid call (B29). Any failure answers null: the job still saves.
import { randomUUID } from "node:crypto";
import type { AddressPlace } from "@jovi/shared";
import type { Logger } from "../../../platform/logger";
import type { AddressFinder, JobCreateCheck } from "./ports";

export type PlaceLookup = (
  userId: string,
  businessId: string,
  placeId: string,
) => Promise<AddressPlace | null>;

export const placeLookup =
  ({
    addresses,
    rights,
    logger,
  }: {
    addresses: AddressFinder;
    rights: JobCreateCheck;
    logger: Pick<Logger, "warn" | "error">;
  }): PlaceLookup =>
  async (userId, businessId, placeId) => {
    await rights.check(userId, businessId);
    // The phone's search session ended at its pick, so this lookup starts its own.
    const found = await addresses.resolve({ placeId, sessionToken: randomUUID() });
    if (!found.ok) {
      // Reason only: never the place id, address or point.
      if (found.error === "not_allowed")
        logger.error("job place lookup failed", { reason: found.error });
      else logger.warn("job place lookup failed", { reason: found.error });
      return null;
    }
    if (!found.value) return null;
    const { lat, lng, city, postalCode } = found.value;
    return { lat, lng, city, postalCode };
  };
