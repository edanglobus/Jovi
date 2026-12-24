// The Google business search of the Google reviews page (B476): asked 300 ms after the last key from 3
// characters, one session token per opening (Google bills a search and its pick together).
import { PLACE_SEARCH_WAIT_MS, placeSearchText, suggestBusinessPlaces } from "@jovi/shared";
import { randomUUID } from "expo-crypto";
import { useEffect, useState } from "react";
import { api } from "../../auth";
import type { PlaceSearch } from "../edit";

export function usePlaceSearch(businessId: string, text: string): PlaceSearch {
  const [sessionToken] = useState(() => randomUUID());
  const [search, setSearch] = useState<PlaceSearch>({ kind: "idle" });
  const asked = placeSearchText(text);
  useEffect(() => {
    // Too short: no search, and no old places or error from a longer text.
    if (asked === undefined) {
      setSearch({ kind: "idle" });
      return;
    }
    let isLatest = true;
    const timer = setTimeout(async () => {
      setSearch({ kind: "searching" });
      const answer = await api
        .call(suggestBusinessPlaces, {
          params: { businessId },
          body: { text: asked, sessionToken },
        })
        .catch(() => null);
      if (!isLatest) return;
      setSearch(
        answer?.ok
          ? { kind: "found", places: answer.value.suggestions }
          : { kind: "failed", code: answer?.error.code ?? "internal_error" },
      );
    }, PLACE_SEARCH_WAIT_MS);
    return () => {
      isLatest = false;
      clearTimeout(timer);
    };
  }, [businessId, asked, sessionToken]);
  return search;
}
