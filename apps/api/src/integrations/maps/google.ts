// Google Places API (New) adapter (ADR 0019). Tests pass a fake fetch; nothing here may log the
// key, the typed text or an answer.
import { addressLanguage } from "@jovi/shared";
import { countriesOf } from "./countries";
import {
  type AddressSuggestionResult,
  type MapsFailReason,
  type MapsProvider,
  MapsUnavailable,
  type SuggestInput,
} from "./port";

const base = "https://places.googleapis.com/v1";
const timeoutMs = 10_000;
const maxSuggestions = 5;

interface GoogleOptions {
  apiKey: string;
  fetch: typeof globalThis.fetch;
}

interface AutocompleteAnswer {
  suggestions?: {
    placePrediction?: {
      placeId?: unknown;
      distanceMeters?: unknown;
      types?: unknown;
      structuredFormat?: { mainText?: { text?: unknown }; secondaryText?: { text?: unknown } };
    };
  }[];
}

interface PlaceAnswer {
  formattedAddress?: unknown;
  location?: { latitude?: unknown; longitude?: unknown };
  addressComponents?: { longText?: unknown; types?: unknown }[];
}

/** The first component of the first type that has one, e.g. the city. */
function componentOf(body: PlaceAnswer, types: string[]): string | null {
  const components = Array.isArray(body.addressComponents) ? body.addressComponents : [];
  for (const type of types) {
    const found = components.find(
      (c) => Array.isArray(c?.types) && c.types.includes(type) && typeof c.longText === "string",
    );
    if (found && typeof found.longText === "string" && found.longText.trim() !== "") {
      return found.longText.trim();
    }
  }
  return null;
}

// Still Places Details, Essentials tier (ADR 0019).
const FIELD_MASK = "formattedAddress,location,addressComponents";
const CITY_TYPES = ["locality", "sublocality_level_1", "postal_town"];

/** The widest circle Google takes, in meters: about an hour's drive. A preference, not a limit. */
const NEAR_METERS = 50_000;

/** Israel's edges, rounded outward: it only orders the answers. With no place to prefer Google takes our server's, which is in the US. */
const ISRAEL_BIAS = {
  rectangle: {
    low: { latitude: 29.4, longitude: 34.2 },
    high: { latitude: 33.4, longitude: 35.9 },
  },
};

const nearPart = (near: SuggestInput["near"], [home]: readonly string[]) => {
  if (!near) return home === "il" ? { locationBias: ISRAEL_BIAS } : {};
  const center = { latitude: near.lat, longitude: near.lng };
  return { origin: center, locationBias: { circle: { center, radius: NEAR_METERS } } };
};

/** English is what Google answers in when nothing is sent; its code for Hebrew is the old one. */
const HEBREW = "iw";

const reasonFor = (status: number): MapsFailReason =>
  status === 401 || status === 403 ? "not_allowed" : "unavailable";

interface Found {
  place: AddressSuggestionResult;
  isNear: boolean;
}

/** Google's order is how well each one fits, so the first stays; of the rest, the near ones first. */
function bestThenNear([best, ...rest]: Found[]): AddressSuggestionResult[] {
  if (!best) return [];
  const near = rest.filter(({ isNear }) => isNear);
  const far = rest.filter(({ isNear }) => !isNear);
  return [best, ...near, ...far].map(({ place }) => place);
}

/** Place predictions only, first 5. Query predictions ("pizza near 7th ave") have no place. */
function placesOf(body: AutocompleteAnswer, status: number): AddressSuggestionResult[] {
  const found: Found[] = [];
  for (const suggestion of body.suggestions ?? []) {
    const place = suggestion.placePrediction;
    if (!place) continue;
    const mainText = place.structuredFormat?.mainText?.text;
    const secondaryText = place.structuredFormat?.secondaryText?.text;
    if (typeof place.placeId !== "string" || typeof mainText !== "string") {
      throw new MapsUnavailable("unavailable", status);
    }
    found.push({
      place: {
        placeId: place.placeId,
        mainText,
        secondaryText: typeof secondaryText === "string" ? secondaryText : null,
        ...(Array.isArray(place.types) && place.types.includes("route") && { isStreet: true }),
      },
      isNear: typeof place.distanceMeters === "number" && place.distanceMeters <= NEAR_METERS,
    });
    if (found.length === maxSuggestions) break;
  }
  return bestThenNear(found);
}

export function createGoogleMapsProvider({ apiKey, fetch }: GoogleOptions): MapsProvider {
  async function call(url: string, init: RequestInit): Promise<Response> {
    try {
      return await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    } catch {
      // Not kept as cause: the error may hold the request.
      throw new MapsUnavailable("unavailable");
    }
  }

  async function json<T>(answer: Response): Promise<T> {
    const body = (await answer.json().catch(() => undefined)) as T | undefined;
    if (body === undefined || body === null)
      throw new MapsUnavailable("unavailable", answer.status);
    return body;
  }

  return {
    async suggest({ text, sessionToken, kind, near, countries = countriesOf(null) }) {
      // B295: a business search asks for establishments, not street addresses.
      const types = kind === "business" ? { includedPrimaryTypes: ["establishment"] } : {};
      const answer = await call(`${base}/places:autocomplete`, {
        method: "POST",
        headers: { "content-type": "application/json", "X-Goog-Api-Key": apiKey },
        body: JSON.stringify({
          input: text,
          sessionToken,
          includedRegionCodes: countries,
          ...(addressLanguage(text) === "he" && { languageCode: HEBREW }),
          ...types,
          ...nearPart(near, countries),
        }),
      });
      if (!answer.ok) throw new MapsUnavailable(reasonFor(answer.status), answer.status);
      const body = await json<AutocompleteAnswer>(answer);
      return placesOf(body, answer.status);
    },

    async resolve({ placeId, sessionToken, language = "en" }) {
      const query = new URLSearchParams({ sessionToken });
      if (language === "he") query.set("languageCode", HEBREW);
      const answer = await call(`${base}/places/${encodeURIComponent(placeId)}?${query}`, {
        method: "GET",
        headers: { "X-Goog-Api-Key": apiKey, "X-Goog-FieldMask": FIELD_MASK },
      });
      if (answer.status === 404) return null;
      if (answer.status === 400) {
        const body = (await answer.json().catch(() => undefined)) as
          | { error?: { status?: unknown } }
          | undefined;
        if (body?.error?.status === "INVALID_ARGUMENT") return null;
      }
      if (!answer.ok) throw new MapsUnavailable(reasonFor(answer.status), answer.status);
      const body = await json<PlaceAnswer>(answer);
      const { formattedAddress: text, location } = body;
      const lat = location?.latitude;
      const lng = location?.longitude;
      if (typeof text !== "string" || typeof lat !== "number" || typeof lng !== "number") {
        throw new MapsUnavailable("unavailable", answer.status);
      }
      return {
        text,
        lat,
        lng,
        city: componentOf(body, CITY_TYPES),
        postalCode: componentOf(body, ["postal_code"]),
      };
    },
  };
}
