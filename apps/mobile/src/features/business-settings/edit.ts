// The edit pages of Business settings (B476): what each field starts with, what Save sends, and what
// a refused or unsure save leaves. The hook keeps what is typed; the pages only draw.
// Spec: agent-os/specs/2026-12-24-0400-phone-business-settings
import {
  type AddressForm,
  type ApiResult,
  addressBody,
  type BusinessAddress,
  type BusinessDetails,
  type GooglePlace,
  isBusinessName,
  isBusinessPhone,
  isRefused,
  mayHaveWorked,
  missingAddressFields,
  oneLine,
  placeCards,
  shareOf,
  type TeamMember,
  toE164,
  zoneOptions,
} from "@jovi/shared";
import { type TextKey, t } from "../../i18n";
import { phoneText } from "../team";
import { type EditPart, refusedView, taxKeeper, zoneCity, zoneName } from "./business";
import type { Read } from "./read";
import { shareExample, shareIntro, shareNote } from "./tech-share";

/** What the fields of all pages hold; each page has some of them. */
export interface EditValues extends AddressForm {
  name: string;
  phone: string;
  search: string;
  googlePlace: GooglePlace | null;
  percent: string;
  techSharesTax: boolean;
  timeZone: string;
}
/** Only what was typed: a background read moves the other fields. */
export type Typed = Partial<EditValues>;
export type FieldErrors = Partial<Record<keyof EditValues, string>>;

type DetailsPart = Exclude<EditPart, "share">;
export type DetailsBody = Partial<{
  name: string;
  phone: string | null;
  address: BusinessAddress;
  googlePlace: GooglePlace | null;
  techSharesTax: boolean;
  timeZone: string;
}>;

const addressForm = (address: BusinessAddress | null): AddressForm => ({
  street: address?.street ?? "",
  unit: address?.unit ?? "",
  city: address?.city ?? "",
  region: address?.region ?? "",
  postalCode: address?.postalCode ?? "",
});

const FIELD_LINES = {
  name: "businessSettings.contact.nameWrong",
  phone: "businessSettings.contact.phoneWrong",
  street: "businessSettings.address.streetMissing",
  unit: "businessSettings.address.unitWrong",
  city: "businessSettings.address.cityMissing",
  region: "businessSettings.address.regionMissing",
  postalCode: "businessSettings.address.postalCodeMissing",
  googlePlace: "businessSettings.reviews.wrong",
  percent: "businessSettings.techShare.wrong",
} as const satisfies Partial<Record<keyof EditValues, TextKey>>;
type CheckedField = keyof typeof FIELD_LINES;

const linesOf = (fields: readonly CheckedField[]): FieldErrors =>
  Object.fromEntries(fields.map((field) => [field, t(FIELD_LINES[field])]));

/** `errors`: nothing is sent. `body` null: nothing changed. */
export type Change<Body> = { errors: FieldErrors } | { body: Body | null };

const phoneOf = (typed: string): string | null => {
  const phone = toE164(typed);
  return phone.ok ? phone.value : null;
};

interface DetailsEdit {
  typed: Typed;
  saved: BusinessDetails;
  /** What an earlier Save sent with no clear answer: it may be saved. */
  unsure: ReadonlySet<string>;
}
type Checked = { body: DetailsBody; wrong: CheckedField[] };

function contactChange({ typed, saved, unsure }: DetailsEdit): Checked {
  const { name = saved.name, phone = phoneText(saved.phone) } = typed;
  const sentName = oneLine(name);
  // Cleaned on both sides: an old name with a tab, not touched, is not sent.
  const hasName = sentName !== oneLine(saved.name) || unsure.has("name");
  const hasPhone = phoneOf(phone) !== saved.phone || unsure.has("phone");
  const wrong: CheckedField[] = [];
  if (hasName && !isBusinessName(name)) wrong.push("name");
  if (!isBusinessPhone(phone)) wrong.push("phone");
  return {
    body: { ...(hasName && { name: sentName }), ...(hasPhone && { phone: phoneOf(phone) }) },
    wrong,
  };
}

const pickAddress = ({ street, unit, city, region, postalCode }: Typed): Partial<AddressForm> => ({
  ...(street !== undefined && { street }),
  ...(unit !== undefined && { unit }),
  ...(city !== undefined && { city }),
  ...(region !== undefined && { region }),
  ...(postalCode !== undefined && { postalCode }),
});

function addressChange({ typed, saved, unsure }: DetailsEdit): Checked {
  const before = addressForm(saved.address);
  const form = { ...before, ...pickAddress(typed) };
  const address = addressBody(form, saved.address);
  const isSame = JSON.stringify(address) === JSON.stringify(addressBody(before, saved.address));
  if (isSame && !unsure.has("address")) return { body: {}, wrong: [] };
  return { body: { address }, wrong: missingAddressFields(form) };
}

function reviewsChange({ typed: { googlePlace }, saved, unsure }: DetailsEdit): Checked {
  const isSame = googlePlace?.placeId === saved.googlePlace?.placeId;
  const isKept = googlePlace === undefined || (isSame && !unsure.has("googlePlace"));
  return { body: isKept ? {} : { googlePlace }, wrong: [] };
}

function taxChange({ typed, saved, unsure }: DetailsEdit): Checked {
  const before = saved.techSharesTax ?? false;
  const { techSharesTax = before } = typed;
  const isSame = techSharesTax === before && !unsure.has("techSharesTax");
  return { body: isSame ? {} : { techSharesTax }, wrong: [] };
}

function zoneChange({ typed, saved, unsure }: DetailsEdit): Checked {
  const { timeZone = saved.timeZone } = typed;
  const isSame = timeZone === saved.timeZone && !unsure.has("timeZone");
  return { body: isSame ? {} : { timeZone }, wrong: [] };
}

const DETAILS_CHANGES: Record<DetailsPart, (edit: DetailsEdit) => Checked> = {
  contact: contactChange,
  address: addressChange,
  reviews: reviewsChange,
  tax: taxChange,
  "time-zone": zoneChange,
};

/**
 * What Save sends of the business's details: only what is not as saved. What an earlier Save sent with
 * no clear answer goes again, also when it is the old value: it may be saved.
 */
export function detailsChange(part: DetailsPart, edit: DetailsEdit): Change<DetailsBody> {
  const { body, wrong } = DETAILS_CHANGES[part](edit);
  if (wrong.length > 0) return { errors: linesOf(wrong) };
  return { body: Object.keys(body).length > 0 ? body : null };
}

/** The same for the share, which is money and has its own call. */
export function shareChange(
  typed: Typed,
  saved: number,
  unsure: ReadonlySet<string>,
): Change<{ defaultTechPercent: number }> {
  const percent = typed.percent === undefined ? saved : shareOf(typed.percent);
  if (percent === null) return { errors: linesOf(["percent"]) };
  const isSame = percent === saved && !unsure.has("defaultTechPercent");
  return { body: isSame ? null : { defaultTechPercent: percent } };
}

/** The API's field errors as lines by field; a path no field shows is left out. */
function apiErrors(details: readonly { path: string }[] | undefined): FieldErrors {
  const fields = (details ?? []).map(({ path }) => {
    const [first = "", inner] = path.split(".");
    if (first === "defaultTechPercent") return "percent";
    return first === "address" && inner ? inner : first;
  });
  return linesOf(fields.filter((field): field is CheckedField => field in FIELD_LINES));
}

type Failure = Extract<ApiResult<unknown>, { ok: false }>;

/** What a failed save leaves on the page. Null: the call itself broke, so nobody knows. */
export function saveFailure(answer: Failure | null) {
  if (answer === null) {
    return { errors: {}, problem: t("businessSettings.edit.unsure"), isUnsure: true };
  }
  const errors = apiErrors(answer.error.details);
  if (Object.keys(errors).length > 0) return { errors, problem: null, isUnsure: false };
  const isUnsure = mayHaveWorked(answer);
  const isOffline = answer.status === undefined && answer.error.code === "service_unavailable";
  const why = isUnsure ? "businessSettings.edit.unsure" : "businessSettings.edit.notSaved";
  return { errors, problem: t(isOffline ? "businessSettings.edit.offline" : why), isUnsure };
}

export type PlaceSearch =
  | { kind: "idle" | "searching" }
  | { kind: "found"; places: GooglePlace[] }
  | { kind: "failed"; code: string };

/** The line under the search field. */
function searchLine(search: PlaceSearch): string | null {
  switch (search.kind) {
    case "idle":
      return null;
    case "searching":
      return t("businessSettings.reviews.searching");
    case "found":
      return search.places.length === 0 ? t("businessSettings.reviews.none") : null;
    case "failed":
      return t(
        search.code === "rate_limited"
          ? "businessSettings.reviews.limited"
          : "businessSettings.reviews.unavailable",
      );
  }
}

export interface EditState {
  typed: Typed;
  errors: FieldErrors;
  problem: string | null;
  locked: boolean;
}

function detailsPage(part: DetailsPart, typed: Typed, saved: BusinessDetails, search: PlaceSearch) {
  switch (part) {
    case "contact": {
      const { name = saved.name, phone = phoneText(saved.phone) } = typed;
      return {
        part,
        title: t("businessSettings.contact.title"),
        why: t("businessSettings.contact.why"),
        values: { name, phone },
      };
    }
    case "address":
      return {
        part,
        title: t("businessSettings.address.title"),
        why: t("businessSettings.address.why"),
        values: { ...addressForm(saved.address), ...pickAddress(typed) },
      };
    case "reviews": {
      const { search: text = "", googlePlace = saved.googlePlace } = typed;
      const found = search.kind === "found" ? search.places : [];
      return {
        part,
        title: t("businessSettings.reviews.title"),
        why: t("businessSettings.reviews.why"),
        values: { search: text, googlePlace },
        searchLine: searchLine(search),
        cards: placeCards(googlePlace, found).map((place) => ({
          ...place,
          picked: place.placeId === googlePlace?.placeId,
        })),
      };
    }
    case "tax": {
      const { techSharesTax = saved.techSharesTax ?? false } = typed;
      return {
        part,
        title: t("businessSettings.tax.title"),
        why: t("businessSettings.tax.why"),
        values: { techSharesTax },
        keepers: [false, true].map((isSplit) => ({
          techSharesTax: isSplit,
          name: taxKeeper(isSplit),
          line: t(isSplit ? "businessSettings.tax.splitLine" : "businessSettings.tax.businessLine"),
          picked: isSplit === techSharesTax,
        })),
      };
    }
    case "time-zone": {
      const { timeZone = saved.timeZone } = typed;
      return {
        part,
        title: t("businessSettings.zone.title"),
        why: t("businessSettings.zone.why"),
        values: { timeZone },
        zones: zoneOptions(saved.timeZone).map((zone) => ({
          timeZone: zone,
          name: zoneName(zone),
          city: zoneCity(zone),
          picked: zone === timeZone,
        })),
      };
    }
  }
}

function sharePage(typed: Typed, saved: number, members: readonly TeamMember[] | null) {
  const { percent = String(saved) } = typed;
  const intro = shareIntro(members);
  return {
    part: "share" as const,
    title: t("businessSettings.techShare.title"),
    why: intro,
    intro,
    values: { percent },
    note: shareNote(members),
    example: shareExample(percent),
  };
}

const TITLES = {
  contact: "businessSettings.contact.title",
  address: "businessSettings.address.title",
  reviews: "businessSettings.reviews.title",
  share: "businessSettings.techShare.title",
  tax: "businessSettings.tax.title",
  "time-zone": "businessSettings.zone.title",
} as const satisfies Record<EditPart, TextKey>;

/** The page's title, also while there is nothing to edit. */
export const editTitle = (part: EditPart): string => t(TITLES[part]);

export function editView(options: {
  part: EditPart;
  canOpen: boolean;
  details: Read<BusinessDetails>;
  /** The default percent. */
  split: Read<{ defaultTechPercent: number }>;
  team: Read<{ members: TeamMember[] }>;
  search: PlaceSearch;
  state: EditState;
}) {
  const { part, canOpen, details, split, team, search, state } = options;
  const isGone = [details, split, team].some(({ data }) => isRefused(data));
  if (!canOpen || isGone) return refusedView();
  const { errorCode } = part === "share" ? split : details;
  const waiting =
    errorCode === null
      ? { kind: "loading" as const, text: t("businessSettings.edit.loading") }
      : {
          kind: "failed" as const,
          text: t("businessSettings.edit.failed"),
          retry: t("businessSettings.retry"),
        };
  const { typed, errors, problem, locked } = state;
  const ready = { kind: "ready" as const, problem, locked };
  if (part === "share") {
    if (split.data === undefined || isRefused(split.data)) return waiting;
    const members = team.data && !isRefused(team.data) ? team.data.members : null;
    const page = sharePage(typed, split.data.defaultTechPercent, members);
    // Said while typing: with no percent there is no example to look at.
    const live = page.example ? {} : linesOf(["percent"]);
    return { ...ready, ...page, errors: { ...errors, ...live } };
  }
  if (details.data === undefined || isRefused(details.data)) return waiting;
  return { ...ready, errors, ...detailsPage(part, typed, details.data, search) };
}
export type EditView = ReturnType<typeof editView>;
export type ReadyView<Part extends EditPart = EditPart> = Extract<
  EditView,
  { kind: "ready"; part: Part }
>;
