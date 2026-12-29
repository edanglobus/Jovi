// What a close or a correction changes besides the jobs: what the customer spent and the tech's
// balance. Read again when it lands: the panel it was sent from may be closed by then (B469).
import type { QueryClient } from "@tanstack/react-query";

export function readMoneyAgain(client: QueryClient, businessId: string): Promise<unknown> {
  const changed = [
    ["jobs"],
    ["customers"],
    ["team", businessId, "balances"],
    ["money", businessId, "balances"],
    ["insights", "balances", businessId],
  ];
  return Promise.all(changed.map((queryKey) => client.invalidateQueries({ queryKey })));
}
