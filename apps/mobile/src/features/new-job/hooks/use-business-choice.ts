// Which business New job is for (B80): the fixed one, the last used, or the first by id, and the
// Business row and sheet. Rules live in ../business.ts; this only wires them to React.
// Spec: agent-os/specs/2026-12-19-1430-new-job-business-picker, wiring tests B293
import type { BusinessActions } from "@jovi/shared";
import { useCallback, useEffect, useMemo, useState } from "react";
import { deviceStorage } from "../../auth";
import { businessRow, hasChoice, pickerSheet } from "../business";
import {
  choiceBusinessId,
  loadLastUsed,
  pickAndSave,
  tapBusinessRow,
  type Warn,
} from "../business-choice";
import { createLastBusinessStore } from "../last-business-store";
import { useMyBusinesses } from "./use-my-businesses";

// No logger in the app yet.
const warn: Warn = (line, errorName) => console.warn(line, errorName);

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
    void loadLastUsed(store, warn).then((found) => {
      if (live) setLastUsed(found);
    });
    return () => {
      live = false;
    };
  }, [store]);

  const businessId = choiceBusinessId(businesses, { fixed, lastUsed, picked });
  const names = useMyBusinesses(userId, hasChoice(businesses));
  const row = businessId
    ? businessRow({ businesses, chosenId: businessId, fixed: fixed !== null, names: names.data })
    : null;
  const sheet =
    businessId && names.data
      ? pickerSheet({ businesses, names: names.data, chosenId: businessId })
      : null;

  const tap = useCallback(
    () => tapBusinessRow({ fixed: fixed !== null, names, openSheet: () => setSheetOpen(true) }),
    [fixed, names],
  );

  const pick = useCallback(
    (id: string) => {
      void pickAndSave(store, id, warn).then((next) => {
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
