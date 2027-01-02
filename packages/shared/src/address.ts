/** The API has one address field: the apt or gate note goes after the street (F1). */
export function addressWithNote(street: string, note: string): string {
  const apt = note.trim();
  return apt === "" ? street.trim() : `${street.trim()}, ${apt}`;
}

/** A town or a street alone: no number before the first comma. Only for a hint: such a place can be right. */
export const lacksStreetNumber = (address: string): boolean => {
  const [start = ""] = address.split(",");
  return start.trim() !== "" && !/\d/.test(start);
};

// "FL 33101" is Florida, so a floor has 1 or 2 digits. "Route #9" and "3 Suite S Main" are streets.
const UNIT =
  /(?<!\b(?:route|rte|hwy|highway))[\s,·]+((?:(?:apartment|apt|unit|suite|ste|room|rm|floor)\b\.?\s*#?|#)\s*(?:[a-z]{0,2}\d[\w-]*(?=[\s,]|$)|[a-z](?=\s*(?:,|$)))|fl\.?\s*\d{1,2}(?=[\s,]|$)|(?:דירה|קומה)\s*(?:\d+|[א-ת])(?=[\s,]|$))/i;

/** The typed address without its apt, unit or floor, which Google rarely knows, and those (B991). */
export function withoutUnit(typed: string): { address: string; unit: string } {
  const found = UNIT.exec(typed);
  // Nothing before it is no street: "unit 4" stays as typed.
  if (!found?.[1] || found.index === 0) return { address: typed, unit: "" };
  const after = typed.slice(found.index + found[0].length);
  const rest = withoutUnit((typed.slice(0, found.index) + after).trim());
  const unit = found[1].trim();
  return { address: rest.address, unit: rest.unit ? `${unit}, ${rest.unit}` : unit };
}

/** Puts a typed unit after a picked address, unless that one has it already. */
export const withUnit = (address: string, unit: string): string =>
  withoutUnit(address).unit ? address : addressWithNote(address, unit);

/** "412" of "412 7th Ave", never the "7th" of a street's name. */
const NUMBER_FIRST = /^(\d+[a-z]?(?:[-/]\w+)?)\s+\S/i;
/** "12" of "Herzl 12". */
const NUMBER_LAST = /\S\s+(\d{1,4}[a-z]?(?:\/\d+)?)$/i;
/** In Hebrew the number comes after the street, and the city may follow with no comma. */
const NUMBER_HEBREW = /[א-ת]\s+(\d{1,4}[א-ת]?(?:\/\d+)?)(?=\s|$)/;

/** A picked street that Google has no house number for, with the typed one. Null: none was typed. */
function streetWithNumber(typed: string, street: string): string | null {
  const [start = ""] = typed.trim().split(",");
  const first = NUMBER_FIRST.exec(start)?.[1];
  // "7 ave" for 7th Ave: the number is the street's name.
  const isName = (number: string) => new RegExp(`(?:^|\\s)${number}(?![\\d])`, "i").test(street);
  if (first) return isName(first) && !/^\S+\s+\d/.test(start) ? null : `${first} ${street}`;
  const last = (NUMBER_HEBREW.exec(start) ?? NUMBER_LAST.exec(start))?.[1];
  return last && !isName(last) ? `${street} ${last}` : null;
}

/**
 * What a picked suggestion fills in (B991). The typed unit comes back after it. `isWhole` false: only the
 * street is known, so the typed number is kept and the place, the middle of the street, is not sent.
 */
export function pickedAddress(
  typed: string,
  place: { mainText: string; secondaryText: string | null; isStreet?: boolean | undefined },
): { text: string; unit: string; isWhole: boolean } {
  const { address, unit } = withoutUnit(typed);
  const numbered = place.isStreet ? streetWithNumber(address, place.mainText) : null;
  const street = numbered ?? place.mainText;
  const full = place.secondaryText ? `${street}, ${place.secondaryText}` : street;
  return { text: withUnit(full, unit), unit, isWhole: numbered === null };
}

/** True while the picked text is all there and only something after it was added, e.g. ", Apt 4". */
export const keepsPick = (picked: string, typed: string): boolean =>
  typed === picked || (typed.startsWith(picked) && /^[\s,·]/.test(typed.slice(picked.length)));

/** The language to answer an address search in: the one it is typed in (B991). */
export const addressLanguage = (text: string): "en" | "he" => (/[א-ת]/.test(text) ? "he" : "en");

/** A pause in typing is always answered: nobody waits longer than this after the last key (B1023). */
const ADDRESS_PAUSE_MS = 300;

/** While an address is typed, first often and then less: 12 calls are one search of the plan (B677). */
const gapAfter = (asks: number): number => (asks <= 4 ? 250 : asks <= 8 ? 500 : 1000);

/** How long after this key to ask; `asks` counts those of this search, and the first one goes at once. */
export const addressAskWait = (last: { at: number; asks: number } | null, now: number): number =>
  last === null ? 0 : Math.min(Math.max(0, last.at + gapAfter(last.asks) - now), ADDRESS_PAUSE_MS);
