// Which business a new job goes to (ADR 0010: create bodies name the business), and the Business
// row (N.1) and "Create this job for" sheet (N.2) when the person creates jobs in more than one.
// Spec: agent-os/specs/2026-12-19-1430-new-job-business-picker
import type { BusinessActions, MyBusiness } from "@jovi/shared";
import { t } from "../../i18n";

/** Businesses where the person may create jobs, by id. */
const creatorIds = (businesses: BusinessActions) =>
  Object.keys(businesses)
    .filter((id) => businesses[id]?.includes("job.create"))
    .sort();

/**
 * The first business, by id, where the person may create jobs; null hides New job. Sorted so
 * the pick never changes between opens and works before names load or offline.
 */
export function jobBusinessId(businesses: BusinessActions): string | null {
  return creatorIds(businesses)[0] ?? null;
}

/**
 * The business chosen when New job opens: the slot's or customer card's (`fixed`), else the last
 * used one while the token still gives it `job.create`, else the first by id.
 */
export function chosenBusinessId(
  businesses: BusinessActions,
  { fixed, lastUsed }: { fixed: string | null; lastUsed: string | null },
): string | null {
  const ids = creatorIds(businesses);
  if (fixed && ids.includes(fixed)) return fixed;
  if (lastUsed && ids.includes(lastUsed)) return lastUsed;
  return ids[0] ?? null;
}

/** What the names read gave: the list, still loading (undefined). */
type Names = readonly MyBusiness[] | undefined;

export interface BusinessRowView {
  /** null until the names read answers. */
  name: string | null;
  hint: string;
  /** False when a slot or customer card fixed the business: no chevron, no sheet. */
  opensSheet: boolean;
}

/** True when the person creates jobs in 2 or more businesses: the Business row shows. */
export const hasChoice = (businesses: BusinessActions) => creatorIds(businesses).length >= 2;

/** The Business row (N.1): only for a person who creates jobs in 2 or more businesses. */
export function businessRow(input: {
  businesses: BusinessActions;
  chosenId: string;
  fixed: boolean;
  names: Names;
}): BusinessRowView | null {
  if (!hasChoice(input.businesses)) return null;
  const name = input.names?.find((line) => line.id === input.chosenId)?.name ?? null;
  return { name, hint: t("newJob.business.hint"), opensSheet: !input.fixed };
}

/**
 * What a tap on the row does: names read failed reads them again. While names load it does
 * nothing, so a sheet with no lines never opens by itself later.
 */
export function rowTap(input: {
  fixed: boolean;
  names: "loading" | "ready" | "failed";
}): "nothing" | "open_sheet" | "read_again" {
  if (input.fixed || input.names === "loading") return "nothing";
  return input.names === "failed" ? "read_again" : "open_sheet";
}

export interface PickerLine {
  id: string;
  initial: string;
  name: string;
  subtitle: string;
  checked: boolean;
}

/**
 * The sheet (N.2): one line per business with `job.create`, in the route's order (name, then
 * id). A business the route does not list (token older than a leave) is left out.
 */
export function pickerSheet(input: {
  businesses: BusinessActions;
  names: readonly MyBusiness[];
  chosenId: string;
}): { title: string; body: string; lines: PickerLine[] } {
  const ids = new Set(creatorIds(input.businesses));
  return {
    title: t("newJob.business.sheetTitle"),
    body: t("newJob.business.sheetBody"),
    lines: input.names
      .filter((line) => ids.has(line.id))
      .map((line) => ({
        id: line.id,
        initial: line.name.slice(0, 1).toUpperCase(),
        name: line.name,
        subtitle: t(line.owner ? "newJob.business.owner" : "newJob.business.member"),
        checked: line.id === input.chosenId,
      })),
  };
}

/** A tap on a sheet line: saved as last used, the sheet closes on that business. */
export async function pickBusiness(
  lastUsed: { save(businessId: string): Promise<void> },
  businessId: string,
): Promise<{ chosenId: string; sheetOpen: false }> {
  await lastUsed.save(businessId);
  return { chosenId: businessId, sheetOpen: false };
}
