// The Business details drawer's words and checks (B295), plain so they are tested without a
// browser. Spec: agent-os/specs/2026-12-20-2025-google-review-link
import {
  type BusinessAddress,
  type BusinessDetails,
  DEFAULT_LOCALE,
  DEFAULT_SETTLE_UP_WEEKDAY,
  formatDay,
  type GooglePlace,
  nextSettleUpOn,
  WEEK_MONDAY_FIRST,
  weekdayName,
} from "@jovi/shared";
import type { TextKey } from "../../i18n";
import { phoneText } from "../ui";

/** The business search asks Google from 3 characters (contract `min(3)`)... */
export const PLACE_SEARCH_MIN_LENGTH = 3;
/** ...300 ms after the last key, as the address search does (each call is billed). */
export const PLACE_SEARCH_WAIT_MS = 300;

/** What the owner can change in the drawer. The address is shown only (no web design yet). */
export interface DetailsForm {
  name: string;
  phone: string;
  place: GooglePlace | null;
  /** B195: 0 Sunday to 6 Saturday. */
  settleUpWeekday: number;
}

export const detailsForm = (business: BusinessDetails): DetailsForm => ({
  name: business.name,
  phone: phoneText(business.phone),
  place: business.googlePlace,
  settleUpWeekday: business.settleUp.weekday,
});

/** "1910 Greenville Ave, Dallas, TX 75206": the saved address on one line. */
export function addressLine(address: BusinessAddress | null): string {
  if (!address) return "";
  const street = address.unit ? `${address.street} ${address.unit}` : address.street;
  return `${street}, ${address.city}, ${address.region} ${address.postalCode}`;
}

/** The search text as asked: trimmed, or nothing when too short. */
export function placeSearchText(text: string): string | undefined {
  const trimmed = text.trim();
  return trimmed.length >= PLACE_SEARCH_MIN_LENGTH ? trimmed : undefined;
}

export type DetailsChange = {
  name?: string;
  phone?: string | null;
  googlePlace?: GooglePlace | null;
  settleUpWeekday?: number;
};

/** Only the fields the owner changed; an empty change sends nothing. */
export function changedFields(business: BusinessDetails, form: DetailsForm): DetailsChange {
  const change: DetailsChange = {};
  if (form.name.trim() !== business.name) change.name = form.name.trim();
  if (form.phone.trim() !== phoneText(business.phone)) change.phone = form.phone.trim() || null;
  if (form.place?.placeId !== business.googlePlace?.placeId) change.googlePlace = form.place;
  if (form.settleUpWeekday !== business.settleUp.weekday) {
    change.settleUpWeekday = form.settleUpWeekday;
  }
  return change;
}

/** The cards: the picked place first when the search did not find it, then the search's. */
export function placeCards(picked: GooglePlace | null, found: GooglePlace[]): GooglePlace[] {
  if (!picked || found.some((place) => place.placeId === picked.placeId)) return found;
  return [picked, ...found];
}

export type FieldErrors = Partial<Record<"name" | "phone" | "googlePlace", string>>;

/** The API's field errors by drawer field; a path it doesn't show is left out. */
export function fieldErrors(details: readonly { path: string; message: string }[]): FieldErrors {
  const errors: FieldErrors = {};
  for (const { path, message } of details) {
    const key = path.split(".")[0];
    if (key === "name" || key === "phone" || key === "googlePlace") errors[key] ??= message;
  }
  return errors;
}

/** The line under the search field for a failed search. */
export const searchErrorText = (code: string): TextKey =>
  code === "rate_limited" ? "settings.google.limited" : "settings.google.unavailable";

/** The Day list (B195, design 269:13232): Monday to Sunday, Friday marked Default. */
export const settleUpDays = (): { weekday: number; name: string; isDefault: boolean }[] =>
  WEEK_MONDAY_FIRST.map((weekday) => ({
    weekday,
    name: weekdayName(weekday, DEFAULT_LOCALE),
    isDefault: weekday === DEFAULT_SETTLE_UP_WEEKDAY,
  }));

/** "Fri, Dec 25": the saved day's date from the API, a picked day's previewed. */
export function settleUpCloses(business: BusinessDetails, picked: number, now: Date): string {
  const day =
    picked === business.settleUp.weekday
      ? business.settleUp.nextOn
      : nextSettleUpOn(picked, now, business.timeZone);
  return formatDay(day, DEFAULT_LOCALE);
}
