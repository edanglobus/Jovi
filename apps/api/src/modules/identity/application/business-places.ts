// The business's Google review link search (B295): Google businesses for the typed text. The
// route checks token claims and the Places limit; each search is one billed Places call.
import type { GooglePlace } from "@jovi/shared";
import type { BusinessPlaceSearch, BusinessPlaceSearchResult } from "./ports";

const maxSuggestions = 5;

export const suggestBusinessPlaces =
  ({ places }: { places: BusinessPlaceSearch }) =>
  async (
    _userId: string,
    _businessId: string,
    input: { text: string; sessionToken: string },
  ): Promise<BusinessPlaceSearchResult> => {
    const found = await places.suggest({ text: input.text, sessionToken: input.sessionToken });
    if (!found.ok) return found;
    const value: GooglePlace[] = found.value.slice(0, maxSuggestions);
    return { ok: true, value };
  };
