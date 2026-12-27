// One row of billing.admin_changes as the contract names it, and in words for the email (B681, B848).
import {
  type AdminChange,
  adminChangeSchema,
  type Cents,
  formatMoney,
  oneLine,
  paidFeatureSchema,
} from "@jovi/shared";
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

const planOf = (saved: unknown) => {
  const lines = field(saved, "features");
  return {
    name: field(saved, "name"),
    visible: field(saved, "visible"),
    priceCents: field(saved, "price_cents"),
    // Without the features only the database knows, or a deploy would hide the whole change.
    features: Array.isArray(lines)
      ? lines
          .filter((line) => paidFeatureSchema.safeParse(field(line, "key")).success)
          .map((line) => ({
            key: field(line, "key"),
            on: field(line, "on"),
            monthLimit: field(line, "month_limit"),
          }))
      : undefined,
  };
};

function named({ what, before, after }: SavedChange): unknown {
  const [kind, key] = what.split(".");
  if (what === "business.plan") return { kind: "business_plan", before, after };
  if (kind === "business_feature")
    return { kind, feature: key, before: ownFeature(before), after: ownFeature(after) };
  if (kind === "feature")
    return { kind: "switch", feature: key, before: switchOf(before), after: switchOf(after) };
  if (kind === "plan")
    return { kind: "plan", plan: key, before: planOf(before), after: planOf(after) };
  return null;
}

/** Null: a change this version can't read. A deploy migrates first, so the database may know more. */
export const readChange = (saved: SavedChange): Change | null =>
  adminChangeSchema.shape.change.safeParse(named(saved)).data ?? null;

const minutes = (iso: string) => `${iso.slice(0, 16).replace("T", " ")} UTC`;

/** "Texting is on, 50 a month". */
function featureWords(
  feature: string,
  { on, monthLimit }: { on: boolean; monthLimit: number | null },
) {
  const now = `${featureName(feature)} is ${on ? "on" : "off"}`;
  return on && monthLimit !== null ? `${now}, ${monthLimit} a month` : now;
}

function ownFeatureWords(
  feature: string,
  now: Extract<Change, { kind: "business_feature" }>["after"],
) {
  const words = [featureWords(feature, now)];
  if (now.choice === "plan") words.push("as its plan says");
  if (now.endsAt !== null) words.push(`until ${minutes(now.endsAt)}`);
  return words.join(", ");
}

/** What differs, as it is now. A feature the plan had no line for was off. */
function planWords({ before, after }: Extract<Change, { kind: "plan" }>) {
  const words: string[] = [];
  if (after.name !== before.name) words.push(`its name is ${oneLine(after.name)}`);
  if (after.visible !== before.visible)
    words.push(after.visible ? "owners see it" : "it is hidden from owners");
  if (after.priceCents !== before.priceCents)
    words.push(
      after.priceCents === null
        ? "it has no price"
        : `it costs ${formatMoney(after.priceCents as Cents)} a month`,
    );
  for (const line of after.features) {
    const old = before.features.find(({ key }) => key === line.key);
    if (line.on !== (old?.on ?? false) || line.monthLimit !== (old?.monthLimit ?? null))
      words.push(featureWords(line.key, line));
  }
  return words.length > 0 ? words.join("; ") : "it gives the same as before";
}

function switchWords({ feature, before, after }: Extract<Change, { kind: "switch" }>) {
  if (after.paused) {
    const paused = `${featureName(feature)} is paused`;
    // A new number saved with the pause must not go unseen.
    return after.dayLimit === null || after.dayLimit === before.dayLimit
      ? paused
      : `${paused}; its number is ${after.dayLimit} a day`;
  }
  return `${featureName(feature)} is on${after.dayLimit === null ? "" : `, ${after.dayLimit} a day`}`;
}

/** What it is now, in one line. */
export function changeWords(saved: SavedChange): string {
  const change = readChange(saved);
  switch (change?.kind) {
    case "business_plan":
      return `the plan is ${change.after.plan}`;
    case "business_feature":
      return ownFeatureWords(change.feature, change.after);
    case "plan":
      return `the plan ${change.plan}: ${planWords(change)}`;
    case "switch":
      return switchWords(change);
    default:
      return `${saved.what} changed`;
  }
}

/** For the subject. A change for everyone only says what changed: its email has the rest. */
export function changeSubject(saved: SavedChange): string {
  const change = readChange(saved);
  if (change?.kind === "plan") return `the plan ${change.plan} changed`;
  if (change?.kind === "switch") return `${featureName(change.feature)} changed`;
  return changeWords(saved);
}

/** A time from the database, for the email: "2026-12-28 14:30 UTC". */
export const changeTime = (at: string) => minutes(new Date(at).toISOString());
