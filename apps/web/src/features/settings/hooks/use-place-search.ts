// The Google business search of the Google row (B295): asked 300 ms after the last key from 3
// characters, one session token per opening (Places bills a search and its pick together).
import {
  type GooglePlace,
  PLACE_SEARCH_WAIT_MS,
  placeSearchText,
  suggestBusinessPlaces,
  uuidv7,
} from "@jovi/shared";
import { useEffect, useState } from "react";
import { getApi } from "../../../api";
import type { TextKey } from "../../../i18n";
import { searchErrorText } from "../business-details";

export type PlaceSearch =
  | { kind: "idle" }
  | { kind: "searching" }
  | { kind: "found"; places: GooglePlace[] }
  | { kind: "failed"; error: TextKey };

export function usePlaceSearch(businessId: string | null, text: string) {
  const [sessionToken] = useState(() => uuidv7());
  const [search, setSearch] = useState<PlaceSearch>({ kind: "idle" });
  useEffect(() => {
    const asked = placeSearchText(text);
    // Below 3 characters: no search, and no old cards or error from a longer text.
    if (!businessId || asked === undefined) {
      setSearch({ kind: "idle" });
      return;
    }
    let live = true;
    const timer = setTimeout(async () => {
      setSearch({ kind: "searching" });
      const result = await getApi().call(suggestBusinessPlaces, {
        params: { businessId },
        body: { text: asked, sessionToken },
      });
      if (!live) return;
      setSearch(
        result.ok
          ? { kind: "found", places: result.value.suggestions }
          : { kind: "failed", error: searchErrorText(result.error.code) },
      );
    }, PLACE_SEARCH_WAIT_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [businessId, text, sessionToken]);
  return search;
}
