// Address suggestions while a new job's address is typed (B82). The route checks token claims
// and the rate; this checks the caller's live right first, since each vendor call costs money (B29).
import type { AddressSuggestion } from "@jovi/shared";
import type { AddressFinder, AddressLookup, JobCreateCheck } from "./ports";

const maxSuggestions = 5;

export const suggestAddresses =
  ({ addresses, rights }: { addresses: AddressFinder; rights: JobCreateCheck }) =>
  async (
    userId: string,
    businessId: string,
    input: { text: string; sessionToken: string },
  ): Promise<AddressLookup<AddressSuggestion[]>> => {
    await rights.check(userId, businessId);
    const found = await addresses.suggest(input);
    return found.ok ? { ok: true, value: found.value.slice(0, maxSuggestions) } : found;
  };
