// What useBusinessChoice does with the last used store, the names read and the sheet (B80), as
// plain functions so vitest can test the wiring without React. Rules live in ./business.ts.
// Spec: agent-os/specs/2026-12-19-1520-new-job-hook-tests
import type { BusinessActions } from "@jovi/shared";
import { chosenBusinessId, pickBusiness, rowTap } from "./business";

/** A fixed log line and the error's name, never the id. */
export type Warn = (line: string, errorName: string) => void;

const nameOf = (error: unknown) => (error instanceof Error ? error.name : "unknown");

/** The saved last used business; storage that can't be read gives null (first by id). */
export function loadLastUsed(
  store: { load(): Promise<string | null> },
  warn: Warn,
): Promise<string | null> {
  return store.load().catch((error: unknown) => {
    warn("last business read failed", nameOf(error));
    return null;
  });
}

/**
 * The chosen business: null while last used is still read (undefined), so the form never opens
 * on a wrong business. A sheet pick beats last used; a slot or customer card beats both.
 */
export function choiceBusinessId(
  businesses: BusinessActions,
  input: { fixed: string | null; lastUsed: string | null | undefined; picked: string | null },
): string | null {
  if (input.lastUsed === undefined) return null;
  return chosenBusinessId(businesses, {
    fixed: input.fixed,
    lastUsed: input.picked ?? input.lastUsed,
  });
}

/** A tap on the Business row: a failed names read is read again, loaded names open the sheet. */
export function tapBusinessRow(input: {
  fixed: boolean;
  names: { isError: boolean; data: unknown; refetch(): Promise<unknown> };
  openSheet(): void;
}): void {
  const { names } = input;
  const state = names.isError ? "failed" : names.data ? "ready" : "loading";
  const next = rowTap({ fixed: input.fixed, names: state });
  if (next === "read_again") void names.refetch();
  if (next === "open_sheet") input.openSheet();
}

/** A sheet pick: saved as last used. A failed save only loses the default for next time. */
export function pickAndSave(
  store: { save(businessId: string): Promise<void> },
  businessId: string,
  warn: Warn,
): Promise<{ chosenId: string; sheetOpen: false }> {
  return pickBusiness(store, businessId).catch((error: unknown) => {
    warn("last business save failed", nameOf(error));
    return { chosenId: businessId, sheetOpen: false as const };
  });
}
