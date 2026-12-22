// Turns a text key into words for one locale (constants-and-text.md). The app owns the words;
// this is the engine, so it is tested once.
import { languageOf } from "../constants/locales";

type PluralForm = "one" | "two" | "other";

/** A text with plural forms. `other` is required; the language's plural rule picks the form. */
export type PluralText = Partial<Record<PluralForm, string>> & { other: string };
export type TextEntry = string | PluralText;
export type TextParams = Readonly<Record<string, string | number>>;

export interface Translator<K extends string> {
  (key: K, params?: TextParams): string;
  /** True when this locale or its fallback has the key. */
  has(key: string): key is K;
}

interface Options<K extends string> {
  locale: string;
  texts: Readonly<Partial<Record<K, TextEntry>>>;
  /** The full text (English) for keys the locale lacks. */
  fallback?: Readonly<Record<K, TextEntry>>;
}

// Our own rules, since Hermes (the phone's JS engine) has no plural rules. Source: Unicode CLDR.
const pluralRules = new Map<string, (count: number) => PluralForm>([
  ["en", (count) => (count === 1 ? "one" : "other")],
  [
    "he",
    (count) => {
      if (count === 1 || (count > 0 && count < 1)) return "one";
      return count === 2 ? "two" : "other";
    },
  ],
]);

function pluralRule(locale: string): (count: number) => PluralForm {
  const rule = pluralRules.get(languageOf(locale));
  if (!rule) throw new Error(`No plural rule for "${locale}": add its language to pluralRules`);
  return (count) => rule(Math.abs(count));
}

const PARAM = /\{(\w+)\}/g;

export function createTranslator<K extends string>(options: Options<K>): Translator<K> {
  const { locale, texts, fallback } = options;
  const plural = pluralRule(locale);
  const lookup = (key: string): TextEntry | undefined =>
    (texts as Record<string, TextEntry>)[key] ??
    (fallback as Record<string, TextEntry> | undefined)?.[key];

  const translate = (key: K, params: TextParams = {}): string => {
    const text = lookup(key);
    // Typecheck stops unknown app keys; a key built at run time shows itself, never a blank.
    if (text === undefined) return key;
    const count = params.count;
    const words =
      typeof text === "string"
        ? text
        : typeof count === "number"
          ? (text[plural(count)] ?? text.other)
          : text.other;
    // A missing param stays visible, so a bug shows in the UI instead of a blank.
    return words.replace(PARAM, (whole, name: string) => {
      const value = params[name];
      return value === undefined ? whole : String(value);
    });
  };

  return Object.assign(translate, { has: (key: string): key is K => lookup(key) !== undefined });
}
