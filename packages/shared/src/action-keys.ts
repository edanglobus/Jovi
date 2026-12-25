/**
 * One Idempotency-Key per action and body (B334): Try again with the same body reuses its key, so
 * it never lands twice; another body, or the same one after it worked, gets a new key.
 */
export function actionKeys(newKey: () => string) {
  let last: { action: string; key: string } | null = null;
  const has = (action: unknown) => last?.action === JSON.stringify(action);
  return {
    /** The action was sent before and never answered well. */
    has,
    withKey: async <T>(action: unknown, send: (key: string) => Promise<T>): Promise<T> => {
      if (last === null || !has(action)) last = { action: JSON.stringify(action), key: newKey() };
      const answer = await send(last.key);
      last = null;
      return answer;
    },
  };
}
export type ActionKeys = ReturnType<typeof actionKeys>;
