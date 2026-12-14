// The close outbox (F15) wired to the device: one per signed-in person, sent in rounds when the
// tabs open, when the app comes back, and every 30 s while something waits. Rules live in
// ../close-outbox.ts. Spec: agent-os/specs/2026-12-14-2020-tech-offline
import { closeJob } from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { api, deviceStorage, sessionStore, useSignedIn } from "../../auth";
import {
  type CloseOutbox,
  createCloseOutbox,
  createSendRounds,
  type SavedClose,
} from "../close-outbox";

/** How often a round runs while the app is open and a close waits. */
export const OUTBOX_RETRY_MS = 30_000;

type Outbox = CloseOutbox & { rounds: ReturnType<typeof createSendRounds> };

// One outbox per person, so every screen sees the same list and rounds never overlap.
const outboxes = new Map<string, Outbox>();

function outboxFor(userId: string): Outbox {
  let outbox = outboxes.get(userId);
  if (!outbox) {
    const store = createCloseOutbox(deviceStorage, userId);
    // api.call sends the token signed in now: a round stops once that is someone else.
    const isOwner = () => {
      const state = sessionStore.state();
      return state.status === "signed_in" && state.session.userId === userId;
    };
    const rounds = createSendRounds(
      store,
      (saved) =>
        api.call(closeJob, {
          params: { jobId: saved.jobId },
          body: saved.body,
          idempotencyKey: saved.key,
        }),
      isOwner,
    );
    outbox = { ...store, rounds };
    outboxes.set(userId, outbox);
    // Load the saved list, so screens show it at once.
    void store.list().catch(() => undefined);
  }
  return outbox;
}

const noItems: SavedClose[] = [];
const noSubscribe = () => () => undefined;

/** The signed-in person's outbox, its current list and whether it was read; null signed out. */
export function useCloseOutbox(): { outbox: Outbox; items: SavedClose[]; ready: boolean } | null {
  const userId = useSignedIn()?.userId ?? null;
  const outbox = userId ? outboxFor(userId) : null;
  const items = useSyncExternalStore(
    outbox ? outbox.subscribe : noSubscribe,
    outbox ? outbox.snapshot : () => noItems,
  );
  return outbox ? { outbox, items, ready: outbox.isReady() } : null;
}

/** Runs the send rounds while the tabs are open (mounted once, in the tabs layout). */
export function useOutboxRounds() {
  const queryClient = useQueryClient();
  const userId = useSignedIn()?.userId ?? null;

  useEffect(() => {
    if (!userId) return;
    const outbox = outboxFor(userId);
    const run = () => {
      void outbox.rounds.run().then(({ closed }) => {
        // A close landed: the job, the offers and the balance read again.
        if (closed.length > 0) void queryClient.invalidateQueries();
      });
    };
    run();
    const onState = AppState.addEventListener("change", (state) => {
      if (state === "active") run();
    });
    const timer = setInterval(() => {
      const waiting = outbox.snapshot().some((s) => s.notSent === null);
      if (waiting && AppState.currentState === "active") run();
    }, OUTBOX_RETRY_MS);
    return () => {
      onState.remove();
      clearInterval(timer);
    };
  }, [userId, queryClient]);
}
