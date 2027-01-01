// The job the owner just sent (B957, design/v4/servlex-look picture 30): Today has it on top, lit for a moment, so
// nobody has to look for it. It stays on top while it waits; the next one, an Undo or a log out takes its place.
import { useEffect, useState, useSyncExternalStore } from "react";

export interface JustSent {
  jobId: string;
  /** The only tech who got it, or null for several. */
  name: string | null;
}

const LIT_MS = 2000;

let now: JustSent | null = null;
const listeners = new Set<() => void>();

export const justSent = {
  set(next: JustSent | null) {
    now = next;
    for (const listener of listeners) listener();
  },
  read: () => now,
  listen(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

/** `isShown`: Today has the job already, so the moment of light is not spent on a page that still reads. */
export function useJustSent(isShown: (jobId: string) => boolean) {
  const sent = useSyncExternalStore(justSent.listen, justSent.read);
  const [seen, setSeen] = useState<JustSent | null>(null);
  const isHere = sent !== null && isShown(sent.jobId);
  useEffect(() => {
    if (!isHere) return;
    const timer = setTimeout(() => setSeen(sent), LIT_MS);
    return () => clearTimeout(timer);
  }, [isHere, sent]);
  return sent && { ...sent, isLit: isHere && seen !== sent };
}
