// The phone's own pickers in the person's clock (B1040), not the phone's.
import { DEFAULT_LOCALE, isClock24 } from "@jovi/shared";

/** An iPhone's wheels take the clock from a language: British English has 24 hours. */
export const iosClock = () => ({ locale: isClock24() ? "en-GB" : DEFAULT_LOCALE });
export const androidClock = () => ({ is24Hour: isClock24() });
