// Pwned Passwords range API (k-anonymity): only the first 5 hex characters of the SHA-1 leave the
// API; the answer lists every suffix with that prefix and we look for ours here. No key needed.
// https://haveibeenpwned.com/API/v3#PwnedPasswords
import { createHash } from "node:crypto";
import { LeakedPasswordLookupFailed, type LeakedPasswords } from "./port";

const RANGE_URL = "https://api.pwnedpasswords.com/range/";
const TIMEOUT_MS = 3_000;

export function createPwnedPasswords(deps: { fetch: typeof globalThis.fetch }): LeakedPasswords {
  return {
    async isLeaked(password) {
      const sha1 = createHash("sha1").update(password, "utf8").digest("hex").toUpperCase();
      const prefix = sha1.slice(0, 5);
      const suffix = sha1.slice(5);
      let response: Response;
      try {
        response = await deps.fetch(`${RANGE_URL}${prefix}`, {
          // Padding hides the real answer size from anyone watching the wire.
          headers: { "Add-Padding": "true", "user-agent": "jovi-api" },
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
      } catch (error) {
        // Our own short error with only the error's name (TimeoutError, TypeError), never its text.
        throw new LeakedPasswordLookupFailed(
          undefined,
          error instanceof Error ? error.name : "unknown",
        );
      }
      if (!response.ok) throw new LeakedPasswordLookupFailed(response.status);
      const body = await response.text().catch(() => {
        throw new LeakedPasswordLookupFailed(response.status);
      });
      for (const line of body.split("\n")) {
        const [hashSuffix, count] = line.trim().split(":");
        // Padding lines have a count of 0: not leaked.
        if (hashSuffix === suffix && Number(count) > 0) return true;
      }
      return false;
    },
  };
}
