// Address suggestions while a person types (B82): New job, and a customer's address and properties
// (B620), moved down from New job.
import { type AddressSuggestion, suggestAddresses } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { getApi } from "../../api";
import { useSettled } from "./use-settled";

/** Suggestions are asked from this many typed characters (contract `min(3)`). */
const SUGGEST_MIN_LENGTH = 3;

// Not a record's id, so random and not a UUIDv7.
const newSessionToken = () => crypto.randomUUID();

/**
 * Up to 5 suggestions for the typed address. Any failure (maps down, too many searches) answers
 * none: the address is then sent as typed.
 */
async function readSuggestions(
  businessId: string,
  text: string,
  sessionToken: string,
): Promise<AddressSuggestion[]> {
  const result = await getApi().call(suggestAddresses, {
    body: { businessId, text, sessionToken },
  });
  return result.ok ? result.value.suggestions : [];
}

/** `isKnown`: picked from a list or saved, so there is nothing to suggest for it. */
export function useSuggestions(
  businessId: string,
  address: string,
  isKnown: boolean,
): AddressSuggestion[] {
  const [sessionToken] = useState(newSessionToken);
  // What the field opened with was typed or saved before: suggestions start with the first key.
  const [opened] = useState(address);
  const typed = address.trim();
  const wanted =
    !isKnown && address !== opened && typed.length >= SUGGEST_MIN_LENGTH ? typed : null;
  const settled = useSettled(wanted);
  const text = wanted === null ? null : settled;
  const suggestions = useQuery({
    queryKey: ["addresses", "suggest", businessId, text],
    queryFn: () => readSuggestions(businessId, text ?? "", sessionToken),
    enabled: text !== null,
  });
  return text === null ? [] : (suggestions.data ?? []);
}
