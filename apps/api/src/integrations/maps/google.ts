// Google Places API (New) adapter (ADR 0019). Tests pass a fake fetch; nothing here may log the
// key, the typed text or an answer.
import {
  type AddressSuggestionResult,
  type MapsFailReason,
  type MapsProvider,
  MapsUnavailable,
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
      structuredFormat?: { mainText?: { text?: unknown }; secondaryText?: { text?: unknown } };
    };
  }[];
}

interface PlaceAnswer {
  formattedAddress?: unknown;
  location?: { latitude?: unknown; longitude?: unknown };
}

const reasonFor = (status: number): MapsFailReason =>
  status === 401 || status === 403 ? "not_allowed" : "unavailable";

/** Place predictions only, first 5. Query predictions ("pizza near 7th ave") have no place. */
function placesOf(body: AutocompleteAnswer, status: number): AddressSuggestionResult[] {
  const found: AddressSuggestionResult[] = [];
  for (const suggestion of body.suggestions ?? []) {
    const place = suggestion.placePrediction;
    if (!place) continue;
    const mainText = place.structuredFormat?.mainText?.text;
    const secondaryText = place.structuredFormat?.secondaryText?.text;
    if (typeof place.placeId !== "string" || typeof mainText !== "string") {
      throw new MapsUnavailable("unavailable", status);
    }
    found.push({
      placeId: place.placeId,
      mainText,
      secondaryText: typeof secondaryText === "string" ? secondaryText : null,
    });
    if (found.length === maxSuggestions) break;
  }
  return found;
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
    async suggest({ text, sessionToken }) {
      const answer = await call(`${base}/places:autocomplete`, {
        method: "POST",
        headers: { "content-type": "application/json", "X-Goog-Api-Key": apiKey },
        body: JSON.stringify({ input: text, sessionToken, includedRegionCodes: ["us"] }),
      });
      if (!answer.ok) throw new MapsUnavailable(reasonFor(answer.status), answer.status);
      const body = await json<AutocompleteAnswer>(answer);
      return placesOf(body, answer.status);
    },

    async resolve({ placeId, sessionToken }) {
      const query = new URLSearchParams({ sessionToken });
      const answer = await call(`${base}/places/${encodeURIComponent(placeId)}?${query}`, {
        method: "GET",
        headers: { "X-Goog-Api-Key": apiKey, "X-Goog-FieldMask": "formattedAddress,location" },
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
      return { text, lat, lng };
    },
  };
}
