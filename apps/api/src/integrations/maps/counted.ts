// The only maps modules get (B678): each paid call asks the check of the business's plan first.
import { failureReason } from "../../platform/errors";
import type { Logger } from "../../platform/logger";
import { countriesOf } from "./countries";
import {
  type AddressSuggestionResult,
  type MapsProvider,
  MapsUnavailable,
  type PlaceAddress,
  type ResolveInput,
  type SuggestInput,
} from "./port";

/** Who asks, and the business that pays. */
export interface SearchBy {
  userId: string;
  businessId: string;
}

export interface CountedSuggestInput extends Omit<SuggestInput, "near" | "countries"> {
  /** Asked only once this search was taken: finding the point may cost a search too. Never rejects. */
  near?: (() => Promise<SuggestInput["near"] | null>) | undefined;
}

export interface CountedMaps {
  suggest(by: SearchBy, input: CountedSuggestInput): Promise<AddressSuggestionResult[]>;
  resolve(by: SearchBy, input: ResolveInput): Promise<PlaceAddress | null>;
}

interface SearchUse {
  businessId: string;
  feature: "address_search";
  key: string;
  as: { userId: string };
}

/** What `billing` does for a paid feature. An integration never imports a module. */
export interface SearchUses {
  take(use: SearchUse): Promise<"taken" | "not_in_plan" | "limit_reached" | "paused">;
  giveBack(use: SearchUse): Promise<unknown>;
}

/** The vendor said no, so nothing is billed. After a 408 we can't know. */
const isSurelyRefused = (error: unknown) =>
  error instanceof MapsUnavailable &&
  error.status !== undefined &&
  error.status >= 400 &&
  error.status < 500 &&
  error.status !== 408;

export function createCountedMaps({
  maps,
  uses,
  timeZoneOf,
  logger,
}: {
  maps: MapsProvider;
  uses: SearchUses;
  /** The business's time zone, which says the country to look in (B884); null when not known. */
  timeZoneOf: (by: SearchBy) => Promise<string | null>;
  logger: Pick<Logger, "warn" | "error">;
}): CountedMaps {
  async function take(use: SearchUse) {
    const outcome = await uses.take(use).catch((error: unknown) => {
      // Never let it through uncounted: a broken check would be a bill with no end.
      logger.error("address search check failed", { reason: failureReason(error) });
      throw new MapsUnavailable("unavailable");
    });
    if (outcome === "taken") return;
    throw new MapsUnavailable(outcome === "not_in_plan" ? "not_in_plan" : "search_off");
  }

  const giveBack = (use: SearchUse) =>
    uses.giveBack(use).catch((error: unknown) => {
      logger.warn("address search not given back", { reason: failureReason(error) });
    });

  async function counted<T>(by: SearchBy, key: string, call: () => Promise<T>): Promise<T> {
    const use: SearchUse = {
      businessId: by.businessId,
      feature: "address_search",
      key,
      as: { userId: by.userId },
    };
    await take(use);
    try {
      const answer = await call();
      // Only resolve answers null: Google doesn't know the place.
      if (answer === null) await giveBack(use);
      return answer;
    } catch (error) {
      if (isSurelyRefused(error)) await giveBack(use);
      throw error;
    }
  }

  /** An unread zone looks in the US: addresses still come for most, and the next search asks again. */
  const countriesFor = async (by: SearchBy) =>
    countriesOf(
      await timeZoneOf(by).catch((error: unknown) => {
        logger.warn("address search time zone not read", { reason: failureReason(error) });
        return null;
      }),
    );

  // `async`, so outsideTransaction answers with a refused promise and not a plain throw.
  return {
    suggest: async (by, { near, ...input }) => {
      // Free and never rejects, so it is read beside the count: each letter waits for this.
      const zoneCountries = countriesFor(by);
      return counted(by, input.sessionToken, async () => {
        const [point, countries] = await Promise.all([near?.(), zoneCountries]);
        return maps.suggest({ ...input, near: point ?? undefined, countries });
      });
    },
    resolve: async (by, input) => counted(by, input.sessionToken, () => maps.resolve(input)),
  };
}
