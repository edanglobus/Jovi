// The amount as it is typed on the phone's number keys, before a tax: what each key does, the text's
// cents, and saved cents as text. Closing a job and fixing a closed one use it.
import { MAX_CLOSE_CENTS } from "./constants/limits";

export type AmountKey = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "." | "delete";

/** Cents from typed text, by string math: floats never touch money. */
export function typedCents(text: string): number {
  if (text === "") return 0;
  const [whole = "", fraction = ""] = text.split(".");
  return Number(whole || "0") * 100 + Number(fraction.padEnd(2, "0"));
}

/** The amount in the field as text without its sign: "$1,850.5" is "1850.5". What breaks it is dropped. */
export function typedAmount(typed: string): string {
  // Some phones have a comma on the number keys: with no point yet, the last one is the point.
  const text = typed.includes(".") ? typed : typed.replace(/,(\d{0,2})$/, ".$1");
  return [...text.replace(/[^\d.]/g, "")].reduce(
    (kept, key) => typeAmount(kept, key as AmountKey),
    "",
  );
}

/** One key of the amount. A key that would break the amount is ignored. */
export function typeAmount(text: string, key: AmountKey): string {
  if (key === "delete") return text.slice(0, -1);
  if (key === ".") {
    if (text.includes(".")) return text;
    return text === "" ? "0." : `${text}.`;
  }
  const [, fraction] = text.split(".");
  if (fraction !== undefined && fraction.length >= 2) return text;
  const next = text === "0" ? key : `${text}${key}`;
  return typedCents(next) > MAX_CLOSE_CENTS ? text : next;
}

/** Cents as they are typed: "95", or "95.50". */
export const centsAsTyped = (cents: number): string =>
  cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
