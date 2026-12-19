// Public API of the leaked-passwords integration (B132). Pick the adapter from config, nowhere else.
import type { Config } from "../../platform/config";
import { createFakeLeakedPasswords } from "./fake";
import type { LeakedPasswords } from "./port";
import { createPwnedPasswords } from "./pwned-passwords";

export type { LeakedPasswords } from "./port";
export { LeakedPasswordLookupFailed } from "./port";
export { createFakeLeakedPasswords, createPwnedPasswords };

export function createLeakedPasswords(
  config: Pick<Config, "LEAKED_PASSWORDS_PROVIDER">,
  deps: { fetch?: typeof globalThis.fetch } = {},
): LeakedPasswords {
  switch (config.LEAKED_PASSWORDS_PROVIDER) {
    case "fake":
      return createFakeLeakedPasswords();
    case "pwnedpasswords":
      return createPwnedPasswords({ fetch: deps.fetch ?? globalThis.fetch });
  }
}
