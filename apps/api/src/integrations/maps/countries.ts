// Where an address is looked for: in both countries we sell in, with the business's own one preferred (B1005).
// Its time zone says which that is; the saved country can't, because the apps write US for every business.
// Spec: agent-os/specs/2027-01-02-0230-addresses-both-countries

const US_FIRST = ["us", "il"] as const;
const ISRAEL_FIRST = ["il", "us"] as const;
/** The names the time zone database has for Israel's zone. */
const ISRAEL_ZONES = new Set(["Asia/Jerusalem", "Asia/Tel_Aviv", "Israel"]);

/** Lowercase country codes, the business's own first. The US leads when the zone is not known. */
export const countriesOf = (timeZone: string | null): readonly string[] =>
  timeZone !== null && ISRAEL_ZONES.has(timeZone) ? ISRAEL_FIRST : US_FIRST;
