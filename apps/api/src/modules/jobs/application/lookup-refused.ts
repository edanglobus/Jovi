// Test code only: what a job save meets when address search is off (B678).
import { placeLookup } from "./place-lookup";
import type { AddressLookupFailure, JobIdState } from "./ports";

/** The real place lookup, on an address search that refuses; it keeps each log line. */
export function lookupRefusedWith(reason: AddressLookupFailure, state: JobIdState) {
  const lines: string[] = [];
  const places = placeLookup({
    addresses: {
      suggest: async () => ({ ok: false, error: reason }),
      resolve: async () => ({ ok: false, error: reason }),
    },
    rights: { check: async () => undefined },
    jobIds: { state: async () => state },
    picks: { find: async () => null, remember: async () => undefined },
    logger: { warn: (line) => lines.push(line), error: (line) => lines.push(line) },
  });
  return { places, lines };
}
