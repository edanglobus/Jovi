// Which business New job is for (B80): the fixed one, the last used, or the first by id, and the
// Business row and sheet. Rules live in ../business.ts; this only wires them to React.
// Spec: agent-os/specs/2026-12-19-1430-new-job-business-picker
import type { BusinessActions } from "@jovi/shared";
import { useCallback, useEffect, useMemo, useState } from "react";
import { deviceStorage } from "../../auth";
import {
  businessRow,
  chosenBusinessId,
  hasChoice,
  pickBusiness,
  pickerSheet,
  rowTap,
} from "../business";
import { createLastBusinessStore } from "../last-business-store";
import { useMyBusinesses } from "./use-my-businesses";

export function useBusinessChoice(input: {
  userId: string;
  businesses: BusinessActions;
  /** The slot's or customer card's business: the row does not open the sheet. */
  fixed: string | null;
}) {
  const { userId, businesses, fixed } = input;
  const store = useMemo(() => createLastBusinessStore(deviceStorage, userId), [userId]);
  // undefined while the last used is read: the form waits, so it never opens on a wrong business.
  const [lastUsed, setLastUsed] = useState<string | null | undefined>(undefined);
  const [picked, setPicked] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  useEffect(() => {
    let live = true;
    // Storage that can't be read falls back to the first by id.
    void store
      .load()
      .catch((error: unknown) => {
        // No logger in the app yet: a fixed line and the error's name, never the id.
        console.warn("last business read failed", error instanceof Error ? error.name : "unknown");
        return null;
      })
      .then((found) => {
        if (live) setLastUsed(found);
      });
    return () => {
      live = false;
    };
  }, [store]);

  const businessId =
    lastUsed === undefined
      ? null
      : chosenBusinessId(businesses, { fixed, lastUsed: picked ?? lastUsed });
  const names = useMyBusinesses(userId, hasChoice(businesses));
  const row = businessId
    ? businessRow({ businesses, chosenId: businessId, fixed: fixed !== null, names: names.data })
    : null;
  const sheet =
    businessId && names.data
      ? pickerSheet({ businesses, names: names.data, chosenId: businessId })
      : null;

  const tap = useCallback(() => {
    const state = names.isError ? "failed" : names.data ? "ready" : "loading";
    const next = rowTap({ fixed: fixed !== null, names: state });
    if (next === "read_again") void names.refetch();
    if (next === "open_sheet") setSheetOpen(true);
  }, [fixed, names]);

  const pick = useCallback(
    (id: string) => {
      // A failed write only loses the default for next time; the pick still happens.
      void pickBusiness(store, id)
        .catch((error: unknown) => {
          console.warn(
            "last business save failed",
            error instanceof Error ? error.name : "unknown",
          );
          return { chosenId: id, sheetOpen: false as const };
        })
        .then((next) => {
          setPicked(next.chosenId);
          setSheetOpen(next.sheetOpen);
        });
    },
    [store],
  );

  return {
    businessId,
    store,
    row,
    sheet,
    sheetOpen,
    tap,
    pick,
    closeSheet: useCallback(() => setSheetOpen(false), []),
  };
}
