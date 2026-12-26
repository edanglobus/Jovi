/**
 * One Idempotency-Key per action and body (B334): Try again with the same body reuses its key, so
 * it never lands twice; another body, or the same one after it worked, gets a new key.
 */
export function actionKeys(newKey: () => string) {
  let last: { action: string; key: string } | null = null;
  const has = (action: unknown) => last?.action === JSON.stringify(action);
  const keyFor = (action: unknown): string => {
    if (last === null || !has(action)) last = { action: JSON.stringify(action), key: newKey() };
    return last.key;
  };
  return {
    /** For a call whose failure is a value: the action's key, the same one until `done`. */
    keyFor,
    /** The action worked: the same one again is a new wish, with a new key. */
    done: (action: unknown) => {
      if (has(action)) last = null;
    },
    /** The action was sent before and never answered well. */
    has,
    withKey: async <T>(action: unknown, send: (key: string) => Promise<T>): Promise<T> => {
      const answer = await send(keyFor(action));
      last = null;
      return answer;
    },
  };
}
export type ActionKeys = ReturnType<typeof actionKeys>;
