// Whether the phone is offline (F15): the last API call found no network. Online again at the
// next answer from the API. No netinfo module (shape.md): the send rounds already try again.
// Spec: agent-os/specs/2026-12-15-0715-offline-moves
import type { ApiResult } from "@jovi/shared";

export function createOfflineSignal() {
  let offline = false;
  const listeners = new Set<(offline: boolean) => void>();
  return {
    /** Every API answer passes here. */
    seen(result: ApiResult<unknown>) {
      const now = !result.ok && result.error.code === "service_unavailable";
      if (now === offline) return;
      offline = now;
      for (const listener of listeners) listener(now);
    },
    offline: (): boolean => offline,
    subscribe(listener: (offline: boolean) => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export type OfflineSignal = ReturnType<typeof createOfflineSignal>;
