// The full address and lat, lng of a picked suggestion (B82). value null: unknown place.
// Checks the caller's live right before the paid vendor call (B29). Remembers the caller's pick,
// so the job made from it pays no second lookup (B226).
import type { ResolvedAddress } from "@jovi/shared";
import { failureReason } from "../../../platform/errors";
import type { Logger } from "../../../platform/logger";
import type { AddressFinder, AddressLookup, JobCreateCheck, PickedPlaces } from "./ports";

export const resolveAddress =
  ({
    addresses,
    rights,
    picks,
    logger,
  }: {
    addresses: AddressFinder;
    rights: JobCreateCheck;
    picks: PickedPlaces;
    logger: Pick<Logger, "warn">;
  }) =>
  async (
    userId: string,
    businessId: string,
    input: { placeId: string; sessionToken: string; language?: "en" | "he" | undefined },
  ): Promise<AddressLookup<ResolvedAddress | null>> => {
    await rights.check(userId, businessId);
    const found = await addresses.resolve({ userId, businessId }, input);
    if (found.ok && found.value) {
      const { lat, lng, city, postalCode } = found.value;
      try {
        await picks.remember(userId, businessId, input.placeId, { lat, lng, city, postalCode });
      } catch (error) {
        // The address is still answered; the job then pays one lookup. Reason only.
        logger.warn("job place pick not remembered", { reason: failureReason(error) });
      }
    }
    return found;
  };
