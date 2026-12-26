// The maps integration as the jobs AddressFinder port: MapsUnavailable becomes a result, so the
// application never sees a vendor error.
import { type CountedMaps, MapsUnavailable } from "../../../../integrations/maps";
import type { AddressFinder, AddressLookup } from "../../application/ports";

async function lookup<T>(run: () => Promise<T>): Promise<AddressLookup<T>> {
  try {
    return { ok: true, value: await run() };
  } catch (error) {
    if (error instanceof MapsUnavailable) return { ok: false, error: error.reason };
    throw error;
  }
}

export function createAddressFinder(maps: CountedMaps): AddressFinder {
  return {
    suggest: (by, input) => lookup(() => maps.suggest(by, input)),
    resolve: (by, input) => lookup(() => maps.resolve(by, input)),
  };
}
