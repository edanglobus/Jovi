// Mark paid over one list of jobs (B589). Rules in ../mark-paid.ts.
import { invoiceCalls } from "@jovi/shared";
import { type QueryKey, useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useEffect, useState, useSyncExternalStore } from "react";
import { api } from "../../auth";
import { createMarkPaid } from "../mark-paid";

/** `listKey`: every read of the list starts with it. `isRefused`: the list may not be seen any more. */
export function useMarkPaid(businessId: string, listKey: QueryKey, isRefused: boolean) {
  const client = useQueryClient();
  const [paid] = useState(() =>
    createMarkPaid({
      markPaid: invoiceCalls(api, businessId).markPaid,
      newKey: randomUUID,
      readAgain: () => void client.invalidateQueries({ queryKey: listKey }),
    }),
  );
  useEffect(() => {
    if (isRefused) return undefined;
    paid.open();
    return paid.leave;
  }, [paid, isRefused]);
  useSyncExternalStore(paid.subscribe, paid.state);
  return paid;
}
