// The business's Google review link search (B295): Google businesses for the typed text. The
// route checks token claims and the Places limit; this checks the caller's live right first,
// since each search is one billed Places call (B29).
import type { GooglePlace } from "@jovi/shared";
import type { BusinessManageCheck, BusinessPlaceSearch, BusinessPlaceSearchResult } from "./ports";

const maxSuggestions = 5;

export const suggestBusinessPlaces =
  ({ places, rights }: { places: BusinessPlaceSearch; rights: BusinessManageCheck }) =>
  async (
    userId: string,
    businessId: string,
    input: { text: string; sessionToken: string },
  ): Promise<BusinessPlaceSearchResult> => {
    await rights.check(userId, businessId);
    const found = await places.suggest(
      { userId, businessId },
      { text: input.text, sessionToken: input.sessionToken },
    );
    if (!found.ok) return found;
    const value: GooglePlace[] = found.value.slice(0, maxSuggestions);
    return { ok: true, value };
  };
