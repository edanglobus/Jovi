// How our own emails name a paid feature. Not for customers or owners.
import type { PaidFeature } from "@jovi/shared";

const names: Record<PaidFeature, string> = {
  address_search: "Address search",
  texts: "Texting",
  emails: "Emails to customers",
  photos: "Photos",
};

/** A feature only the database knows is named by its key. */
export const featureName = (key: string): string =>
  Object.entries(names).find(([known]) => known === key)?.[1] ?? key;
