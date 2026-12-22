import { createTranslator, DEFAULT_LOCALE } from "@jovi/shared";
import { en, type TextKey } from "./en";

export type { TextKey } from "./en";

/** Words for a key: `t("app.name")`. A wrong key fails typecheck. */
export const t = createTranslator<TextKey>({ locale: DEFAULT_LOCALE, texts: en });

/** A person's name, or "Removed person" when the row has their id but the API answers no name
 * (null, or "" from the calendar). */
export const personName = (name: string | null | undefined): string => name || t("person.removed");
