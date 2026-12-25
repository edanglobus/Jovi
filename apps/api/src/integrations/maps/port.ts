// Maps port (ADR 0019). Business code depends on this interface, never on a vendor.

export interface AddressSuggestionResult {
  placeId: string;
  mainText: string;
  secondaryText: string | null;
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
  /** The closest to it come first (B626). */
  near?: { lat: number; lng: number } | undefined;
}

export interface MapsProvider {
  /** At most 5. The session token groups one search and its pick for billing. */
  suggest(input: SuggestInput): Promise<AddressSuggestionResult[]>;
  /** null: the place is unknown. */
  resolve(input: { placeId: string; sessionToken: string }): Promise<PlaceAddress | null>;
}

/**
 * - not_allowed: our key is wrong or not allowed. Config problem, alert
 * - unavailable: down, too many calls, a bad answer. Try later
 */
export type MapsFailReason = "not_allowed" | "unavailable";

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
