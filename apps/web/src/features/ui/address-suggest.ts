// Address suggestions while a person types (B82): New job, and a customer's address and properties
// (B620), moved down from New job.
import {
  type AddressSuggestion,
  addressSearchOffError,
  placeSearchText,
  suggestAddresses,
} from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { getApi } from "../../api";
import { useSettled } from "./use-settled";

// Not a record's id, so random and not a UUIDv7.
const newSessionToken = () => crypto.randomUUID();

/** `isOff`: address search is off for now, so the field says to type it all (B678). */
type Answer = { suggestions: AddressSuggestion[]; isOff: boolean };
const nothing: Answer = { suggestions: [], isOff: false };

/**
 * Up to 5 suggestions for the typed address. Any failure (maps down, too many searches) answers
 * none: the address is then sent as typed.
 */
async function readSuggestions(
  businessId: string,
  text: string,
  sessionToken: string,
): Promise<Answer> {
  const result = await getApi().call(suggestAddresses, {
    body: { businessId, text, sessionToken },
  });
  if (result.ok) return { suggestions: result.value.suggestions, isOff: false };
  return { suggestions: [], isOff: result.error.code === addressSearchOffError.code };
}

/** `isKnown`: picked from a list or saved, so there is nothing to suggest for it. */
export function useSuggestions(businessId: string, address: string, isKnown: boolean): Answer {
  const [sessionToken] = useState(newSessionToken);
  // What the field opened with was typed or saved before: suggestions start with the first key.
  const [opened] = useState(address);
  const wanted = !isKnown && address !== opened ? (placeSearchText(address) ?? null) : null;
  const settled = useSettled(wanted);
  const text = wanted === null ? null : settled;
  const { data, isPlaceholderData } = useQuery({
    queryKey: ["addresses", "suggest", businessId, text],
    queryFn: () => readSuggestions(businessId, text ?? "", sessionToken),
    enabled: text !== null,
    // No text is an answer too, so an old "off" doesn't come back with the next letters.
    ...(text === null && { initialData: nothing }),
    // "Off" stays while the next answer is on its way: the form does not jump.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2] === businessId ? previous : undefined,
  });
  if (text === null || !data) return nothing;
  return isPlaceholderData ? { ...data, suggestions: [] } : data;
}
