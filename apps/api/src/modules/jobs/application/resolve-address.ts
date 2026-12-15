// The full address and lat, lng of a picked suggestion (B82). value null: unknown place.
// Checks the caller's live right before the paid vendor call (B29).
import type { ResolvedAddress } from "@jovi/shared";
import type { AddressFinder, AddressLookup, JobCreateCheck } from "./ports";

export const resolveAddress =
  ({ addresses, rights }: { addresses: AddressFinder; rights: JobCreateCheck }) =>
  async (
    userId: string,
    businessId: string,
    input: { placeId: string; sessionToken: string },
  ): Promise<AddressLookup<ResolvedAddress | null>> => {
    await rights.check(userId, businessId);
    return addresses.resolve(input);
  };
