// One row of billing.admin_changes as the contract names it, and in words for the email (B681).
import { type AdminChange, adminChangeSchema } from "@jovi/shared";
import { featureName } from "./feature-names";

/** As the database keeps it: `what` says the kind, `before` and `after` are its values then. */
export interface SavedChange {
  what: string;
  before: unknown;
  after: unknown;
}
type Change = NonNullable<AdminChange["change"]>;

const field = (saved: unknown, name: string): unknown =>
  typeof saved === "object" && saved !== null ? Reflect.get(saved, name) : undefined;

/** Postgres writes an offset, the API answers UTC with a Z. Anything else is left for the schema. */
const utc = (value: unknown) =>
  typeof value === "string" && !Number.isNaN(Date.parse(value))
    ? new Date(value).toISOString()
    : value;

const ownFeature = (saved: unknown) => ({
  choice: field(saved, "choice"),
  on: field(saved, "on"),
  monthLimit: field(saved, "month_limit"),
  endsAt: utc(field(saved, "ends_at")),
});
const switchOf = (saved: unknown) => ({
  paused: field(saved, "paused"),
  dayLimit: field(saved, "day_limit"),
});

function named({ what, before, after }: SavedChange): unknown {
  const [kind, feature] = what.split(".");
  if (what === "business.plan") return { kind: "business_plan", before, after };
  if (kind === "business_feature")
    return { kind, feature, before: ownFeature(before), after: ownFeature(after) };
  if (kind === "feature")
    return { kind: "switch", feature, before: switchOf(before), after: switchOf(after) };
  return null;
}

/** Null: a change this version can't read. A deploy migrates first, so the database may know more. */
export const readChange = (saved: SavedChange): Change | null =>
  adminChangeSchema.shape.change.safeParse(named(saved)).data ?? null;

const minutes = (iso: string) => `${iso.slice(0, 16).replace("T", " ")} UTC`;

function ownFeatureWords(
  feature: string,
  now: Extract<Change, { kind: "business_feature" }>["after"],
) {
  const words = [`${featureName(feature)} is ${now.on ? "on" : "off"}`];
  if (now.on && now.monthLimit !== null) words.push(`${now.monthLimit} a month`);
  if (now.choice === "plan") words.push("as its plan says");
  if (now.endsAt !== null) words.push(`until ${minutes(now.endsAt)}`);
  return words.join(", ");
}

/** What it is now, in one line. */
export function changeWords(saved: SavedChange): string {
  const change = readChange(saved);
  switch (change?.kind) {
    case "business_plan":
      return `the plan is ${change.after.plan}`;
    case "business_feature":
      return ownFeatureWords(change.feature, change.after);
    default:
      return `${saved.what} changed`;
  }
}

/** A time from the database, for the email: "2026-12-28 14:30 UTC". */
export const changeTime = (at: string) => minutes(new Date(at).toISOString());
