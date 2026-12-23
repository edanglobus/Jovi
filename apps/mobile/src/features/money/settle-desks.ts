// The app's settle desks (./settle.ts): one per person and business, above the screens. Money and a
// tech's balance share it, so a settle-up on its way is known on both and a late failure is never
// lost with the screen (B381). When the person leaves, their desks go.
import { onPersonLeaves, type SessionStore } from "@jovi/shared";
import type { Desk } from "./settle";

/** A desk many screens read: `state()` is the same object until something changes. */
export type SharedDesk = Desk & { subscribe: (listener: () => void) => () => void };

export function settleDesks(session: Pick<SessionStore, "state" | "subscribe">) {
  const desks = new Map<string, SharedDesk>();
  onPersonLeaves(session, () => {
    for (const desk of desks.values()) desk.close();
    desks.clear();
  });
  return {
    /** The desk of this person and business; `make` builds it the first time. */
    find(
      { userId, businessId }: { userId: string; businessId: string },
      make: (onChange: () => void) => Desk,
    ): SharedDesk {
      const key = `${userId}/${businessId}`;
      const known = desks.get(key);
      if (known) return known;
      const listeners = new Set<() => void>();
      const desk = make(() => {
        shown = desk.state();
        for (const listener of listeners) listener();
      });
      let shown = desk.state();
      const shared: SharedDesk = {
        ...desk,
        state: () => shown,
        subscribe(listener) {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        },
      };
      desks.set(key, shared);
      return shared;
    },
  };
}
