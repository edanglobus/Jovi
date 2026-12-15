// Address suggestions while a new job's address is typed (B82). Who may ask and how often is
// checked by the route; the vendor sits behind the AddressFinder port.
import type { AddressSuggestion } from "@jovi/shared";
import type { AddressFinder, AddressLookup } from "./ports";

const maxSuggestions = 5;

export const suggestAddresses =
  ({ addresses }: { addresses: AddressFinder }) =>
  async (input: {
    text: string;
    sessionToken: string;
  }): Promise<AddressLookup<AddressSuggestion[]>> => {
    const found = await addresses.suggest(input);
    return found.ok ? { ok: true, value: found.value.slice(0, maxSuggestions) } : found;
  };
