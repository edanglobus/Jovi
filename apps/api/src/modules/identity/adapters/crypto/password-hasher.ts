// Password hashes (B132, login spec, ADR 0015): Argon2id, 19 MiB and 2 passes (OWASP's first
// choice). Prebuilt native binding, no build step. The hash string carries its own salt and costs.
import { type Algorithm, hash, verify } from "@node-rs/argon2";
import type { PasswordHasher } from "../../application/ports";

// `Algorithm` is a const enum, which isolated modules can't read at run time: 2 is Argon2id.
const ARGON2ID = 2 as Algorithm;
const OPTIONS = { algorithm: ARGON2ID, memoryCost: 19_456, timeCost: 2, parallelism: 1 };

export function createPasswordHasher(): PasswordHasher {
  return {
    hash: (password) => hash(password, OPTIONS),
    // A malformed hash is a wrong password, never a crash.
    verify: (stored, password) => verify(stored, password).catch(() => false),
  };
}
