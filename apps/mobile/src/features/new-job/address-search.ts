// One address search on the New job form (B82): waits for typing to stop, keeps one session
// token per search (Google bills a search and its pick as one), drops late answers. Plain TS so
// it is tested without React; hooks/use-address-suggestions.ts wraps it.
import {
  type AddressSuggestion,
  type AddressTrouble,
  ApiFailure,
  addressLanguage,
  addressTroubleOf,
  keepsPick,
  pickedAddress,
  placeSearchText,
  withoutUnit,
  withUnit,
} from "@jovi/shared";
import type { AddressRow } from "./address-suggest";

export const ADDRESS_TYPING_WAIT_MS = 300;

export type AddressPick = { street: string; placeId: string | null };

export interface AddressSearchDeps {
  suggest(input: { text: string; sessionToken: string }): Promise<AddressSuggestion[]>;
  resolve(input: {
    placeId: string;
    sessionToken: string;
    /** Only when it is not English. */
    language?: "he";
  }): Promise<{ text: string }>;
  newSessionToken(): string;
  /** The latest suggestions; [] hides the list. */
  onSuggestions(list: AddressSuggestion[]): void;
  /** After each answer: why there are no rows, which the field says (B678, B1005). */
  onTrouble(trouble: AddressTrouble | null): void;
}

const troubleOf = (list: AddressSuggestion[]): AddressTrouble | null =>
  list.length === 0 ? "none" : null;

export function createAddressSearch(deps: AddressSearchDeps) {
  let typed = "";
  let sessionToken: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Each ask gets a number; only the newest one may show its answer.
  let latest = 0;
  /** The picked suggestion's text: with an apt added after it, there is nothing to search. */
  let picked: string | null = null;
  /** Answers by what was asked, so a deleted letter asks, and pays, nothing. */
  const kept = new Map<string, AddressSuggestion[]>();

  const token = () => {
    sessionToken ??= deps.newSessionToken();
    return sessionToken;
  };
  const stop = () => {
    clearTimeout(timer);
    latest += 1;
  };

  const show = (list: AddressSuggestion[], trouble: AddressTrouble | null = null) => {
    deps.onSuggestions(list);
    deps.onTrouble(trouble);
  };

  async function ask(text: string) {
    const mine = ++latest;
    let list: AddressSuggestion[];
    let trouble: AddressTrouble | null;
    try {
      list = await deps.suggest({ text, sessionToken: token() });
      kept.set(text, list);
      trouble = troubleOf(list);
    } catch (error) {
      // 503, 429 or offline: no list; what was typed stays and can be sent as is.
      list = [];
      trouble = addressTroubleOf(error instanceof ApiFailure ? error.code : null);
    }
    if (mine === latest) show(list, trouble);
  }

  return {
    get typed() {
      return typed;
    },
    type(text: string) {
      typed = text;
      stop();
      if (picked !== null && !keepsPick(picked, text)) picked = null;
      const asked = picked === null ? placeSearchText(withoutUnit(text).address) : undefined;
      if (asked === undefined) {
        show([]);
        return;
      }
      const known = kept.get(asked);
      if (known) {
        show(known, troubleOf(known));
        return;
      }
      timer = setTimeout(() => void ask(asked), ADDRESS_TYPING_WAIT_MS);
    },
    /**
     * Fills in the picked row at once, with its placeId (null for a saved address), so a Save right after
     * never sends the half-typed text. The full address follows, unless the person typed or picked
     * since. A failed resolve keeps the first text: the API reads the place again when it saves. A pick
     * ends the search: the next one gets a new token.
     */
    async pick(row: AddressRow, fill: (pick: AddressPick) => void): Promise<void> {
      stop();
      const mine = latest;
      const found = row.kind === "suggestion" ? pickedAddress(typed, row) : null;
      // Not whole: Google knows the street only, and its middle is not where the house is.
      const placeId = row.kind === "suggestion" && found?.isWhole ? row.placeId : null;
      const fillIn = (street: string) => {
        typed = street;
        picked = placeId === null ? null : street;
        fill({ street, placeId });
      };
      fillIn(row.kind === "suggestion" ? (found?.text ?? typed) : row.text);
      show([]);
      const endedToken = token();
      sessionToken = null;
      kept.clear();
      if (placeId === null) return;
      const full = await deps
        .resolve({
          placeId,
          sessionToken: endedToken,
          ...(addressLanguage(typed) === "he" && { language: "he" }),
        })
        .catch(() => null);
      if (full && mine === latest) fillIn(withUnit(full.text, found?.unit ?? ""));
    },
    /** Stops a waiting ask, e.g. when the screen closes. */
    stop,
  };
}
