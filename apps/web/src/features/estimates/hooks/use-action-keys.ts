import { useRef } from "react";

/**
 * One Idempotency-Key per action and body (B334): Try again with the same body reuses its key, so
 * it never lands twice; another body, or the same one after it worked, gets a new key.
 */
export function useActionKeys() {
  const last = useRef<{ action: string; key: string } | null>(null);
  const has = (action: unknown) => last.current?.action === JSON.stringify(action);
  return {
    /** The action was sent before and never answered well. */
    has,
    withKey: async <T>(action: unknown, send: (key: string) => Promise<T>): Promise<T> => {
      if (!has(action)) {
        last.current = { action: JSON.stringify(action), key: crypto.randomUUID() };
      }
      const answer = await send(last.current?.key as string);
      last.current = null;
      return answer;
    },
  };
}
