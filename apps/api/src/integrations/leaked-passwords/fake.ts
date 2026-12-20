import type { LeakedPasswords } from "./port";

/** A few well-known leaked passwords, so local dev and tests see a refusal. */
const KNOWN_LEAKED = [
  "password",
  "password1",
  "password123",
  "password1234",
  "12345678",
  "123456789",
  "1234567890",
  "qwerty123",
  "iloveyou1",
];

/** In memory: a fixed list plus any the test adds; `checked` counts lookups, never the values. */
export function createFakeLeakedPasswords(leaked: string[] = KNOWN_LEAKED): LeakedPasswords & {
  checked: number;
} {
  const list = new Set(leaked);
  const fake = {
    checked: 0,
    async isLeaked(password: string) {
      fake.checked += 1;
      return list.has(password);
    },
  };
  return fake;
}
