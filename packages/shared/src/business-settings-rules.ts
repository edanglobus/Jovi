// What both apps' Business settings decide the same way (B476, the web's rules of B474). No words here:
// each app has its own.
// Specs: agent-os/specs/2026-12-24-0400-phone-business-settings, 2026-12-24-1015-web-settings-rules
import type { BusinessAddress, GooglePlace, TeamMember } from "./contract/identity";
import type { JobPercentPreview } from "./contract/jobs";
import { oneLine } from "./control-characters";
import { toE164 } from "./phone";

export const BUSINESS_NAME_MAX_LENGTH = 80;

/** As the API counts: cleaned first, and an emoji is one character. */
export function isBusinessName(name: string): boolean {
  const { length } = [...oneLine(name)];
  return length > 0 && length <= BUSINESS_NAME_MAX_LENGTH;
}

/** Blank is right: it clears the phone. */
export const isBusinessPhone = (phone: string): boolean => phone.trim() === "" || toE164(phone).ok;

/** What is typed for an address. */
export interface AddressForm {
  street: string;
  unit: string;
  city: string;
  region: string;
  postalCode: string;
}

const NEEDED_ADDRESS_FIELDS = ["street", "city", "region", "postalCode"] as const;
export type NeededAddressField = (typeof NEEDED_ADDRESS_FIELDS)[number];

export const missingAddressFields = (form: AddressForm): NeededAddressField[] =>
  NEEDED_ADDRESS_FIELDS.filter((field) => oneLine(form[field]) === "");

/** US pilot: a first address is a US one; a saved country is never changed here. */
const DEFAULT_COUNTRY = "US";

/** The whole address, as the API wants it: never one part. */
export const addressBody = (form: AddressForm, saved: BusinessAddress | null): BusinessAddress => ({
  street: oneLine(form.street),
  unit: oneLine(form.unit) || null,
  city: oneLine(form.city),
  region: oneLine(form.region),
  postalCode: oneLine(form.postalCode),
  country: saved?.country ?? DEFAULT_COUNTRY,
});

/** The business search asks Google from 3 characters (contract `min(3)`)... */
export const PLACE_SEARCH_MIN_LENGTH = 3;
/** ...300 ms after the last key, as the address search does (each call is billed). */
export const PLACE_SEARCH_WAIT_MS = 300;

/** A business or address search as asked: cleaned, or nothing when too short (an emoji is one character). */
export function placeSearchText(text: string): string | undefined {
  const asked = oneLine(text);
  return [...asked].length >= PLACE_SEARCH_MIN_LENGTH ? asked : undefined;
}

/** A place saved before the API refused odd characters can be picked again. */
const cleanPlace = (place: GooglePlace): GooglePlace => ({
  ...place,
  name: oneLine(place.name),
  address: place.address === null ? null : oneLine(place.address) || null,
});

/** The places to pick from: the picked one first when the search did not find it. */
export function placeCards(
  picked: GooglePlace | null,
  found: readonly GooglePlace[],
): GooglePlace[] {
  const isFound = !picked || found.some((place) => place.placeId === picked.placeId);
  return (isFound ? found : [picked, ...found]).map(cleanPlace);
}

/** The time zones of the US pilot, east to west, with a key each app has its word for. */
export const US_ZONES = {
  "America/New_York": "eastern",
  "America/Chicago": "central",
  "America/Denver": "mountain",
  "America/Phoenix": "arizona",
  "America/Los_Angeles": "pacific",
  "America/Anchorage": "alaska",
  "Pacific/Honolulu": "hawaii",
} as const;

/** The list: the US zones, and the saved one when it is another. */
export function zoneOptions(saved: string): string[] {
  const zones = Object.keys(US_ZONES);
  return zones.includes(saved) ? zones : [...zones, saved];
}

/** How far − and + move the business's share. */
export const SHARE_STEP = 5;
const MAX_SHARE = 100;

/** The typed share: a whole percent from 0 to 100, else null. */
export function shareOf(typed: string): number | null {
  const text = typed.trim();
  if (!/^\d{1,3}$/.test(text)) return null;
  const percent = Number(text);
  return percent <= MAX_SHARE ? percent : null;
}

/** One − or + from a percent, never under 0 or over 100. */
export const stepShare = (percent: number, by: 1 | -1): number =>
  Math.min(MAX_SHARE, Math.max(0, percent + by * SHARE_STEP));

/**
 * Whose pay a new default leaves alone. A tech with their own share is named also when it equals the
 * default: it stays when the default moves.
 */
export function shareFacts(members: readonly TeamMember[]) {
  const techs = members.filter((member) => member.active && !member.manages);
  const setShares = techs.flatMap((tech) =>
    tech.techPercent === null ? [] : [{ ...tech, techPercent: tech.techPercent }],
  );
  return {
    setShares,
    everyTechSet: techs.length > 0 && setShares.length === techs.length,
  };
}

/**
 * Only a 0% may be an owner's job: the preview answers 0% for an owner (B641) and for a tech set to
 * 0%, so the team says which. Other jobs ask nothing more.
 */
export const mayBeOwners = (
  preview: JobPercentPreview | undefined,
  techId: string | null,
): boolean => preview?.percent === 0 && techId !== null;

/** An owner of this business has the job: no split, whatever percent is saved. */
export const isOwners = (team: readonly TeamMember[], techId: string | null): boolean =>
  team.some((member) => member.userId === techId && member.roleKey === "owner");
