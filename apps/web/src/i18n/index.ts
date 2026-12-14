import { createTranslator, DEFAULT_LOCALE } from "@jovi/shared";
import { en, type TextKey } from "./en";

export type { TextKey } from "./en";

/** Words for a key: `t("app.name")`. A wrong key fails typecheck. */
export const t = createTranslator<TextKey>({ locale: DEFAULT_LOCALE, texts: en });
