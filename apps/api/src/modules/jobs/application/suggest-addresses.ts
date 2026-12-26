// Address suggestions while a new job's address is typed (B82). The route checks token claims
// and the rate; this checks the caller's live right first, since each vendor call costs money (B29).
import type { AddressSuggestion } from "@jovi/shared";
import type { NearPoint } from "./near-point";
import type { AddressFinder, AddressLookup, JobCreateCheck } from "./ports";

const maxSuggestions = 5;

export const suggestAddresses =
  ({
    addresses,
    rights,
    nearPoint,
  }: {
    addresses: AddressFinder;
    rights: JobCreateCheck;
    nearPoint: NearPoint;
  }) =>
  async (
    userId: string,
    businessId: string,
    input: { text: string; sessionToken: string },
  ): Promise<AddressLookup<AddressSuggestion[]>> => {
    await rights.check(userId, businessId);
    const found = await addresses.suggest(
      { userId, businessId },
      // Asked after this search was counted: with one left, the person gets it (B678).
      { ...input, near: () => nearPoint(userId, businessId) },
    );
    return found.ok ? { ok: true, value: found.value.slice(0, maxSuggestions) } : found;
  };
