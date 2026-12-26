import { type ApiError, createTranslator, DEFAULT_LOCALE, errorText } from "@jovi/shared";
import { en, type TextKey } from "./en";

export type { TextKey } from "./en";

/** Words for a key: `t("app.crash.title")`. A wrong key fails typecheck. */
export const t = createTranslator<TextKey>({ locale: DEFAULT_LOCALE, texts: en });

/** Words for a failed API call (errors.md): the app's text for the code, else the API message. */
export const errorMessage = (error: Pick<ApiError["error"], "code" | "message">): string =>
  errorText(t, error);

/** A person's name, or "Removed person" when the row has their id but the API answers no name. */
export const personName = (name: string | null): string => name ?? t("person.removed");

/** For a `PhoneInput` that takes numbers of every country. */
export const countryWords = {
  label: t("phone.country"),
  search: t("phone.country.search"),
  none: t("phone.country.none"),
  close: t("phone.country.close"),
};
