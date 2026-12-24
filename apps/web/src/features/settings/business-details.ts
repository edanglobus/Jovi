// The rows of Settings, Business: words and checks, plain so they are tested without a browser.
// Spec: agent-os/specs/2026-12-23-0013-web-settings-business
import {
  type AddressForm,
  type BusinessAddress,
  type BusinessDetails,
  basisPointsOfText,
  DEFAULT_LOCALE,
  DEFAULT_SETTLE_UP_WEEKDAY,
  formatDay,
  isBusinessName,
  isBusinessPhone,
  missingAddressFields,
  nextSettleUpOn,
  US_ZONES,
  WEEK_MONDAY_FIRST,
  weekdayName,
} from "@jovi/shared";
import { type TextKey, t } from "../../i18n";

/** The line under each wrong field, by field name. */
export type FieldErrors = Partial<Record<string, TextKey>>;

export const checkName = (name: string): FieldErrors =>
  isBusinessName(name) ? {} : { name: "settings.name.wrong" };

export const checkPhone = (phone: string): FieldErrors =>
  isBusinessPhone(phone) ? {} : { phone: "settings.phone.wrong" };

/** "8.25%" -> 825; blank, or only the "%" left, -> null (none); not a rate -> undefined. */
export const taxRateOf = (typed: string): number | null | undefined =>
  /^\s*%?\s*$/.test(typed) ? null : basisPointsOfText(typed);

/** Blank is right: it clears the rate. */
export const checkTaxRate = (typed: string): FieldErrors =>
  taxRateOf(typed) === undefined ? { taxBasisPoints: "priced.problem.tax" } : {};

/** "1910 Greenville Ave, Dallas, TX 75206": the saved address on one line. */
export function addressLine(address: BusinessAddress): string {
  const street = address.unit ? `${address.street} ${address.unit}` : address.street;
  return `${street}, ${address.city}, ${address.region} ${address.postalCode}`;
}

/** The fields of the address row, in order, named as the API names them. */
export const ADDRESS_FIELDS = [
  { key: "street", labelKey: "settings.address.street", maxLength: 200 },
  { key: "unit", labelKey: "settings.address.unit", maxLength: 50 },
  { key: "city", labelKey: "settings.address.city", maxLength: 100 },
  { key: "region", labelKey: "settings.address.state", maxLength: 100 },
  { key: "postalCode", labelKey: "settings.address.zip", maxLength: 20 },
] as const satisfies readonly { key: string; labelKey: TextKey; maxLength: number }[];

export const addressForm = (address: BusinessAddress | null): AddressForm => ({
  street: address?.street ?? "",
  unit: address?.unit ?? "",
  city: address?.city ?? "",
  region: address?.region ?? "",
  postalCode: address?.postalCode ?? "",
});

export const isSameAddress = (a: AddressForm, b: AddressForm): boolean =>
  ADDRESS_FIELDS.every(({ key }) => a[key].trim() === b[key].trim());

const ADDRESS_LINES = {
  street: "settings.address.streetMissing",
  city: "settings.address.cityMissing",
  region: "settings.address.stateMissing",
  postalCode: "settings.address.zipMissing",
} as const;

export const checkAddress = (form: AddressForm): FieldErrors =>
  Object.fromEntries(missingAddressFields(form).map((key) => [key, ADDRESS_LINES[key]]));

const API_LINES: FieldErrors = {
  name: "settings.name.wrong",
  phone: "settings.phone.wrong",
  googlePlace: "settings.google.invalid",
  taxBasisPoints: "priced.problem.tax",
  unit: "settings.address.unitWrong",
  ...ADDRESS_LINES,
};

/** The API's field errors as lines by field; a path no row shows is left out. */
export function fieldErrors(details: readonly { path: string }[]): FieldErrors {
  const errors: FieldErrors = {};
  for (const { path } of details) {
    const [first = "", part] = path.split(".");
    const field = first === "address" && part ? part : first;
    const line = API_LINES[field];
    if (line) errors[field] = line;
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

type UsZone = (typeof US_ZONES)[keyof typeof US_ZONES];

/** The zones of the US pilot by the name people use for them, any other by its generic name. */
function zoneName(timeZone: string): string {
  const zones: Readonly<Record<string, UsZone | undefined>> = US_ZONES;
  const key = zones[timeZone];
  if (key) return t(`settings.zone.${key}`);
  const parts = new Intl.DateTimeFormat(DEFAULT_LOCALE, {
    timeZone,
    timeZoneName: "longGeneric",
  }).formatToParts();
  return parts.find((part) => part.type === "timeZoneName")?.value ?? timeZone;
}

/** "Central Time, Chicago": the zone's own city, not the business's. */
export const zoneText = (timeZone: string): string =>
  t("settings.zone.nameAndCity", {
    name: zoneName(timeZone),
    city: (timeZone.split("/").at(-1) ?? timeZone).replaceAll("_", " "),
  });
