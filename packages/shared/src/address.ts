/** The API has one address field: the apt or gate note goes after the street (F1). */
export function addressWithNote(street: string, note: string): string {
  const apt = note.trim();
  return apt === "" ? street.trim() : `${street.trim()} · ${apt}`;
}

/** A town or a street alone: no number before the first comma. Only for a hint: such a place can be right. */
export const lacksStreetNumber = (address: string): boolean => {
  const [start = ""] = address.split(",");
  return start.trim() !== "" && !/\d/.test(start);
};

// "FL" is not here: it is Florida far more often than a floor.
const UNIT =
  /[\s,·]+((?:(?:apartment|apt|unit|suite|ste|room|rm|floor)\b\.?\s*#?|#|דירה)\s*(?:\d[\w-]*|[a-z]))(?=[\s,]|$)/i;

/** The typed address without its apt or unit, which Google rarely knows, and that unit (B991). */
export function withoutUnit(typed: string): { address: string; unit: string } {
  const found = UNIT.exec(typed);
  // Nothing before it is no street: "unit 4" stays as typed.
  if (!found?.[1] || found.index === 0) return { address: typed, unit: "" };
  const after = typed.slice(found.index + found[0].length);
  return { address: (typed.slice(0, found.index) + after).trim(), unit: found[1].trim() };
}

/** A house number, never the "7th" of a street's name. */
const NUMBER_FIRST = /^(\d+[a-z]?(?:-\d+)?)\s+(\S+)/i;
const NUMBER_LAST = /^(\S+).*\s(\d+[א-ת]?)$/;

/** The typed house number when the picked street came without one, and that street with it. */
function streetWithNumber(typed: string, street: string): string | null {
  const [start = ""] = typed.trim().split(",");
  const isOf = (word: string | undefined) =>
    word !== undefined && street.toLowerCase().includes(word.toLowerCase());
  const first = NUMBER_FIRST.exec(start);
  if (first && isOf(first[2]) && !NUMBER_FIRST.test(street)) return `${first[1]} ${street}`;
  // In Hebrew the number comes after the street.
  const last = addressLanguage(start) === "he" ? NUMBER_LAST.exec(start) : null;
  return last && isOf(last[1]) && lacksStreetNumber(street) ? `${street} ${last[2]}` : null;
}

/**
 * What a picked suggestion fills in (B991). The typed unit comes back after it. `isWhole` false: only the
 * street is known, so the typed number is kept and the place, the middle of the street, is not sent.
 */
export function pickedAddress(
  typed: string,
  { mainText, secondaryText }: { mainText: string; secondaryText: string | null },
): { text: string; unit: string; isWhole: boolean } {
  const { address, unit } = withoutUnit(typed);
  const numbered = streetWithNumber(address, mainText);
  const street = numbered ?? mainText;
  const full = secondaryText ? `${street}, ${secondaryText}` : street;
  return { text: addressWithNote(full, unit), unit, isWhole: numbered === null };
}

/** True while the picked text is all there and only something after it was added, e.g. ", Apt 4". */
export const keepsPick = (picked: string, typed: string): boolean =>
  typed === picked || (typed.startsWith(picked) && /^[\s,·]/.test(typed.slice(picked.length)));

/** The language to answer an address search in: the one it is typed in (B991). */
export const addressLanguage = (text: string): "en" | "he" => (/[א-ת]/.test(text) ? "he" : "en");
