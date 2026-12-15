import type { AddressSuggestionResult, MapsProvider, PlaceAddress } from "./port";

const places: (AddressSuggestionResult & PlaceAddress)[] = [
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
];

/** A few fixed US addresses, in memory; suggests those holding every typed word. Used in tests, local dev and when no key is set. */
export function createFakeMapsProvider(): MapsProvider & {
  calls: { text: string; sessionToken: string }[];
} {
  const calls: { text: string; sessionToken: string }[] = [];
  return {
    calls,
    async suggest({ text, sessionToken }) {
      calls.push({ text, sessionToken });
      // House numbers are left out: any number on a known street finds that street.
      const words = text
        .toLowerCase()
        .split(/\s+/)
        .filter((word) => word !== "" && !/^\d+$/.test(word));
      return places
        .filter((place) => words.every((word) => place.text.toLowerCase().includes(word)))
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
