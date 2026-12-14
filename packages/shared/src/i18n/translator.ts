// Turns a text key into words for one locale (constants-and-text.md). The app owns the words;
// this is the engine, so it is tested once.

/** A text with plural forms. `other` is required; the locale's plural rules pick the form. */
export type PluralText = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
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

const PARAM = /\{(\w+)\}/g;

export function createTranslator<K extends string>(options: Options<K>): Translator<K> {
  const { locale, texts, fallback } = options;
  const plural = new Intl.PluralRules(locale);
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
          ? (text[plural.select(count)] ?? text.other)
          : text.other;
    // A missing param stays visible, so a bug shows in the UI instead of a blank.
    return words.replace(PARAM, (whole, name: string) => {
      const value = params[name];
      return value === undefined ? whole : String(value);
    });
  };

  return Object.assign(translate, { has: (key: string): key is K => lookup(key) !== undefined });
}
