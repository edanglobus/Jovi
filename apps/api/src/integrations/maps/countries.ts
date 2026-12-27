// Which countries an address is looked for in (B884): the business's own. Its time zone says it; the
// saved country can't, because the apps write US for every business.
// Spec: agent-os/specs/2026-12-27-1830-addresses-by-country

const US = ["us"] as const;
const ISRAEL = ["il"] as const;
/** The names the time zone database has for Israel's zone. */
const ISRAEL_ZONES = new Set(["Asia/Jerusalem", "Asia/Tel_Aviv", "Israel"]);

/** Lowercase country codes. The US when the zone is not known, or of a country we don't sell in yet. */
export const countriesOf = (timeZone: string | null): readonly string[] =>
  timeZone !== null && ISRAEL_ZONES.has(timeZone) ? ISRAEL : US;
