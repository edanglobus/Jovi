// Address suggestions while a person types (B82): New job, and a customer's address and properties
// (B620), moved down from New job.
import {
  type AddressSuggestion,
  type AddressTrouble,
  addressAskWait,
  addressLanguage,
  addressTroubleOf,
  placeSearchText,
  resolveAddress,
  suggestAddresses,
  withoutUnit,
} from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { getApi } from "../../api";

// Not a record's id, so random and not a UUIDv7.
const newSessionToken = () => crypto.randomUUID();

/** `trouble`: why there are no rows, which the field says (B678, B1005). */
type Answer = { suggestions: AddressSuggestion[]; trouble: AddressTrouble | null };
/** How long the same letters are not asked, and paid, again. */
const KEPT_MS = 5 * 60_000;
const nothing: Answer = { suggestions: [], trouble: null };

/**
 * Up to 5 suggestions for the typed address. Any failure (maps down, too many searches) answers
 * none and says why: the address can be sent as typed.
 */
async function readSuggestions(
  businessId: string,
  text: string,
  sessionToken: string,
): Promise<Answer> {
  const result = await getApi().call(suggestAddresses, {
    body: { businessId, text, sessionToken },
  });
  if (!result.ok) return { suggestions: [], trouble: addressTroubleOf(result.error.code) };
  const { suggestions } = result.value;
  return { suggestions, trouble: suggestions.length === 0 ? "none" : null };
}

/** The address as it is asked: the first letters at once, then at a pace while the person types. */
function usePaced(wanted: string | null): string | null {
  const [paced, setPaced] = useState(wanted);
  const pace = useRef<{ at: number; asks: number } | null>(null);
  useEffect(() => {
    if (wanted === null) pace.current = null;
    const ask = () => {
      if (wanted !== null) pace.current = { at: Date.now(), asks: (pace.current?.asks ?? 0) + 1 };
      setPaced(wanted);
    };
    const timer = setTimeout(ask, addressAskWait(pace.current, Date.now()));
    return () => clearTimeout(timer);
  }, [wanted]);
  return wanted === null ? null : paced;
}

/** Rows for fewer letters, which show while the person types on: never older than what showed before. */
function useEarlyRows(of: string) {
  const [early, setEarly] = useState<Answer | null>(null);
  const count = useRef({ asked: 0, seen: 0 });
  /** What is on its way now is too old to show. */
  const forget = useCallback(() => {
    count.current.seen = count.current.asked;
    setEarly(null);
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: another business, another list
  useEffect(() => forget, [of]);
  const ask = async (read: () => Promise<Answer>): Promise<Answer> => {
    const mine = ++count.current.asked;
    const answer = await read();
    if (answer.suggestions.length > 0 && mine > count.current.seen) {
      count.current.seen = mine;
      setEarly(answer);
    }
    return answer;
  };
  return { early, ask, forget };
}

/** `isKnown`: picked from a list or saved, so there is nothing to suggest for it. */
export function useSuggestions(businessId: string, address: string, isKnown: boolean) {
  const [sessionToken, setSessionToken] = useState(newSessionToken);
  // What the field opened with was typed or saved before: suggestions start with the first key, or `start`.
  const [opened, setOpened] = useState<string | null>(address);
  const wanted =
    !isKnown && address !== opened ? (placeSearchText(withoutUnit(address).address) ?? null) : null;
  const text = usePaced(wanted);
  const { early, ask, forget } = useEarlyRows(businessId);
  const { data, isPlaceholderData } = useQuery({
    queryKey: ["addresses", "suggest", businessId, text],
    queryFn: () => ask(() => readSuggestions(businessId, text ?? "", sessionToken)),
    enabled: text !== null,
    // A failure is an answer with no rows here, so only one with rows is kept.
    staleTime: (query) => (query.state.data?.suggestions.length ? KEPT_MS : 0),
    // No text is an answer too, so an old "off" doesn't come back with the next letters.
    ...(text === null && { initialData: nothing }),
    // The last answer stays while the next one is on its way: the list and the form do not jump.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2] === businessId ? previous : undefined,
  });

  const isAnswered = text === null || (data !== undefined && !isPlaceholderData);
  // biome-ignore lint/correctness/useExhaustiveDependencies: each answered text, also one kept from before
  useEffect(() => {
    if (isAnswered) forget();
  }, [isAnswered, text, forget]);
  const shown = (isAnswered ? data : (early ?? data)) ?? nothing;

  /** The full address of a pick, or null when it can't be read. Ends the search: Google bills them as one. */
  async function readFull(placeId: string, typed: string): Promise<string | null> {
    setSessionToken(newSessionToken());
    const result = await getApi().call(resolveAddress, {
      body: {
        businessId,
        placeId,
        sessionToken,
        ...(addressLanguage(typed) === "he" && { language: "he" as const }),
      },
    });
    return result.ok ? result.value.address.text : null;
  }
  return { ...(text === null ? nothing : shown), start: () => setOpened(null), readFull };
}
