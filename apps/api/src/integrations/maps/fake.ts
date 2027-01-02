import { countriesOf } from "./countries";
import type { AddressSuggestionResult, MapsProvider, PlaceAddress, SuggestInput } from "./port";

const places: (AddressSuggestionResult & PlaceAddress & { country?: string })[] = [
  {
    placeId: "fake-412-7th-ave",
    mainText: "412 7th Ave",
    secondaryText: "Brooklyn, NY 11215",
    text: "412 7th Ave, Brooklyn, NY 11215, USA",
    lat: 40.6635,
    lng: -73.9826,
    city: "Brooklyn",
    postalCode: "11215",
  },
  {
    placeId: "fake-120-7th-ave",
    mainText: "120 7th Ave",
    secondaryText: "New York, NY 10011",
    text: "120 7th Ave, New York, NY 10011, USA",
    lat: 40.7397,
    lng: -73.9971,
    city: "New York",
    postalCode: "10011",
  },
  {
    placeId: "fake-9-oak-ave",
    mainText: "9 Oak Ave",
    secondaryText: "Austin, TX 78701",
    text: "9 Oak Ave, Austin, TX 78701, USA",
    lat: 30.2672,
    lng: -97.7431,
    city: "Austin",
    postalCode: "78701",
  },
  {
    placeId: "fake-55-elm-st",
    mainText: "55 Elm St",
    secondaryText: "Austin, TX 78702",
    text: "55 Elm St, Austin, TX 78702, USA",
    lat: 30.2621,
    lng: -97.7236,
    city: "Austin",
    postalCode: "78702",
  },
  {
    placeId: "fake-kfar-tavor",
    mainText: "HaMeyasdim St 12",
    secondaryText: "Kfar Tavor",
    text: "HaMeyasdim St 12, Kfar Tavor, Israel",
    lat: 32.6869,
    lng: 35.4206,
    city: "Kfar Tavor",
    postalCode: "1524100",
    country: "il",
  },
];

/** A few fixed businesses for `kind: "business"` (B295). */
const businesses: AddressSuggestionResult[] = [
  {
    placeId: "fake-bright-home-services",
    mainText: "Bright Home Services",
    secondaryText: "1910 Greenville Ave, Dallas, TX, USA",
  },
  {
    placeId: "fake-bright-home-locksmith",
    mainText: "Bright Home Locksmith",
    secondaryText: "88 Elm St, Dallas, TX, USA",
  },
  {
    placeId: "fake-oak-lock-and-key",
    mainText: "Oak Lock and Key",
    secondaryText: "9 Oak Ave, Austin, TX, USA",
  },
];

/** Good enough to order a few addresses. */
const awayFrom = (near: { lat: number; lng: number }, place: PlaceAddress) =>
  Math.hypot(near.lat - place.lat, near.lng - place.lng);

/** A few fixed addresses, in memory: US ones, and one in Israel; suggests those holding every typed word. Used in tests, local dev and when no key is set. */
export function createFakeMapsProvider(): MapsProvider & { calls: SuggestInput[] } {
  const calls: SuggestInput[] = [];
  return {
    calls,
    async suggest({ text, sessionToken, kind, near, countries = countriesOf(null) }) {
      calls.push({ text, sessionToken, countries, ...(kind && { kind }), ...(near && { near }) });
      // House numbers are left out: any number on a known street finds that street.
      const words = text
        .toLowerCase()
        .split(/\s+/)
        .filter((word) => word !== "" && !/^\d+$/.test(word));
      if (kind === "business") {
        return businesses.filter((place) =>
          words.every((word) =>
            `${place.mainText} ${place.secondaryText}`.toLowerCase().includes(word),
          ),
        );
      }
      const rank = (country = "us") => countries.indexOf(country);
      return places
        .filter(({ country = "us" }) => countries.includes(country))
        .filter((place) => words.every((word) => place.text.toLowerCase().includes(word)))
        .sort((a, b) =>
          near ? awayFrom(near, a) - awayFrom(near, b) : rank(a.country) - rank(b.country),
        )
        .slice(0, 5)
        .map(({ placeId, mainText, secondaryText }) => ({ placeId, mainText, secondaryText }));
    },
    async resolve({ placeId }) {
      const place = places.find((p) => p.placeId === placeId);
      if (!place) return null;
      const { text, lat, lng, city, postalCode } = place;
      return { text, lat, lng, city, postalCode };
    },
  };
}
