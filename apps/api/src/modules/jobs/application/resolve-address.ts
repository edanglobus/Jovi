// The full address and lat, lng of a picked suggestion (B82). value null: unknown place.
import type { ResolvedAddress } from "@jovi/shared";
import type { AddressFinder, AddressLookup } from "./ports";

export const resolveAddress =
  ({ addresses }: { addresses: AddressFinder }) =>
  (input: {
    placeId: string;
    sessionToken: string;
  }): Promise<AddressLookup<ResolvedAddress | null>> =>
    addresses.resolve(input);
