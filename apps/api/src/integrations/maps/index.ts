// Public API of the maps integration. Pick the adapter from config, nowhere else (ADR 0019).
import type { Config } from "../../platform/config";
import { createFakeMapsProvider } from "./fake";
import { createGoogleMapsProvider } from "./google";
import type { MapsProvider } from "./port";

export type { CountedMaps, SearchBy } from "./counted";
export { createCountedMaps } from "./counted";
export type {
  AddressSuggestionResult,
  MapsFailReason,
  MapsProvider,
  PlaceAddress,
  PlaceKind,
  SuggestInput,
} from "./port";
export { MapsUnavailable } from "./port";
export { createFakeMapsProvider };

/** GOOGLE_MAPS_API_KEY set: Google. Not set: the fake, so dev and tests need no key. */
export function createMapsProvider(
  config: Config,
  deps: { fetch?: typeof globalThis.fetch } = {},
): MapsProvider {
  if (!config.GOOGLE_MAPS_API_KEY) return createFakeMapsProvider();
  return createGoogleMapsProvider({
    apiKey: config.GOOGLE_MAPS_API_KEY,
    fetch: deps.fetch ?? globalThis.fetch,
  });
}
