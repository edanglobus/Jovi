// One choice a device keeps as a plain word: the look and the background (B672, B675), in both apps.

/** Where the words are kept. Both may throw: a blocked or full storage. */
export interface KeptWords {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** One saved choice. `choiceOf` makes a choice of any saved word. */
export function createChoiceStore<T extends string>(
  storage: KeptWords,
  key: string,
  choiceOf: (saved: string | null) => T,
) {
  const read = () => {
    try {
      return storage.getItem(key);
    } catch {
      return null;
    }
  };
  // Kept here too, so a refused save still works until it closes.
  let choice = choiceOf(read());
  const listeners = new Set<() => void>();
  const tellAll = () => {
    for (const listener of listeners) listener();
  };
  return {
    choice: () => choice,
    pick(next: T) {
      choice = next;
      try {
        storage.setItem(key, next);
      } catch {
        // Blocked or full: the pick holds until the app or page closes.
      }
      tellAll();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    tellAll,
  };
}
