// The maps integration as the jobs AddressFinder port: MapsUnavailable becomes a result, so the
// application never sees a vendor error.
import { type MapsProvider, MapsUnavailable } from "../../../../integrations/maps";
import type { AddressFinder, AddressLookup } from "../../application/ports";

async function lookup<T>(run: () => Promise<T>): Promise<AddressLookup<T>> {
  try {
    return { ok: true, value: await run() };
  } catch (error) {
    if (error instanceof MapsUnavailable) return { ok: false, error: error.reason };
    throw error;
  }
}

export function createAddressFinder(maps: MapsProvider): AddressFinder {
  return {
    suggest: (input) => lookup(() => maps.suggest(input)),
    resolve: (input) => lookup(() => maps.resolve(input)),
  };
}
