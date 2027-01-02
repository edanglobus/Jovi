// Maps port (ADR 0019). Business code depends on this interface, never on a vendor.

export interface AddressSuggestionResult {
  placeId: string;
  mainText: string;
  secondaryText: string | null;
  /** There only when true: a street with no house number in it (B991). */
  isStreet?: boolean;
}

export interface PlaceAddress {
  text: string;
  lat: number;
  lng: number;
  /** The offer's area: locality, else sublocality_level_1, else postal_town. null: none. */
  city: string | null;
  postalCode: string | null;
}

/** address (default): street addresses. business: establishments, for the review link (B295). */
export type PlaceKind = "address" | "business";

export interface SuggestInput {
  text: string;
  sessionToken: string;
  kind?: PlaceKind | undefined;
  /** The best match first, then the ones around it (B626, B991). */
  near?: { lat: number; lng: number } | undefined;
  /** Only places in these: lowercase codes, such as `us`, the one to prefer first. Not set: both, the US first (B1005). */
  countries?: readonly string[] | undefined;
}

export interface ResolveInput {
  placeId: string;
  sessionToken: string;
  /** Of the answered text; English when not set. */
  language?: "en" | "he" | undefined;
}

export interface MapsProvider {
  /** At most 5. The session token groups one search and its pick for billing. */
  suggest(input: SuggestInput): Promise<AddressSuggestionResult[]>;
  /** null: the place is unknown. */
  resolve(input: ResolveInput): Promise<PlaceAddress | null>;
}

/**
 * - not_allowed: our key is wrong or not allowed. Config problem, alert
 * - unavailable: down, too many calls, a bad answer. Try later
 * - not_in_plan: the business doesn't have address search. No vendor was called (B678)
 * - search_off: it has, but its limit is reached or it is paused. No vendor was called (B678)
 */
export type MapsFailReason = "not_allowed" | "unavailable" | "not_in_plan" | "search_off";

/** The message never holds the key, the typed text or the answer body (personal data). */
export class MapsUnavailable extends Error {
  readonly reason: MapsFailReason;
  readonly status: number | undefined;

  constructor(reason: MapsFailReason, status?: number) {
    super(status === undefined ? "Maps provider call failed" : `Maps provider answered ${status}`);
    this.name = "MapsUnavailable";
    this.reason = reason;
    this.status = status;
  }
}
