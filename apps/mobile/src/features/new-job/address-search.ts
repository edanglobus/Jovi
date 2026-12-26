// One address search on the New job form (B82): waits for typing to stop, keeps one session
// token per search (Google bills a search and its pick as one), drops late answers. Plain TS so
// it is tested without React; hooks/use-address-suggestions.ts wraps it.
import {
  type AddressSuggestion,
  ApiFailure,
  addressSearchOffError,
  placeSearchText,
} from "@jovi/shared";
import { type AddressRow, suggestionText } from "./address-suggest";

export const ADDRESS_TYPING_WAIT_MS = 300;

export type AddressPick = { street: string; placeId: string | null };

export interface AddressSearchDeps {
  suggest(input: { text: string; sessionToken: string }): Promise<AddressSuggestion[]>;
  resolve(input: { placeId: string; sessionToken: string }): Promise<{ text: string }>;
  newSessionToken(): string;
  /** The latest suggestions; [] hides the list. */
  onSuggestions(list: AddressSuggestion[]): void;
  /** After each answer: address search is off for now, so the field says to type it all (B678). */
  onSearchOff(isOff: boolean): void;
}

export function createAddressSearch(deps: AddressSearchDeps) {
  let typed = "";
  let sessionToken: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Each ask gets a number; only the newest one may show its answer.
  let latest = 0;

  const token = () => {
    sessionToken ??= deps.newSessionToken();
    return sessionToken;
  };
  const stop = () => {
    clearTimeout(timer);
    latest += 1;
  };

  const show = (list: AddressSuggestion[], isOff = false) => {
    deps.onSuggestions(list);
    deps.onSearchOff(isOff);
  };

  async function ask(text: string) {
    const mine = ++latest;
    let list: AddressSuggestion[];
    let isOff = false;
    try {
      list = await deps.suggest({ text, sessionToken: token() });
    } catch (error) {
      // 503, 429 or offline: no list; what was typed stays and can be sent as is.
      list = [];
      isOff = error instanceof ApiFailure && error.code === addressSearchOffError.code;
    }
    if (mine === latest) show(list, isOff);
  }

  return {
    get typed() {
      return typed;
    },
    type(text: string) {
      typed = text;
      stop();
      const asked = placeSearchText(text);
      if (asked === undefined) {
        show([]);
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
      const isSuggestion = row.kind === "suggestion";
      const placeId = isSuggestion ? row.placeId : null;
      const fillIn = (street: string) => {
        typed = street;
        fill({ street, placeId });
      };
      fillIn(isSuggestion ? suggestionText(row) : row.text);
      show([]);
      const endedToken = token();
      sessionToken = null;
      if (placeId === null) return;
      const full = await deps.resolve({ placeId, sessionToken: endedToken }).catch(() => null);
      if (full && mine === latest) fillIn(full.text);
    },
    /** Stops a waiting ask, e.g. when the screen closes. */
    stop,
  };
}
