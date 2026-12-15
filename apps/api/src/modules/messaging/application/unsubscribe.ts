// The unsubscribe pages' use cases: no login, the token is the proof (B125, RFC 8058).
// A token we did not make costs no database call. Spec: agent-os/specs/2026-12-15-1950-email-unsubscribe
import type { EmailRepo, UnsubscribeOutcome } from "./ports";

interface Deps {
  emails: EmailRepo;
  /** The business and address in a link token, or null for any token we did not make. */
  readToken: (token: string) => { businessId: string; email: string } | null;
}

/** GET: the business name for the page. Changes nothing (mail scanners open links). */
export const unsubscribeTarget =
  ({ emails, readToken }: Deps) =>
  async (token: string): Promise<UnsubscribeOutcome> => {
    const target = readToken(token);
    return target ? emails.unsubscribeTarget(target.businessId) : { outcome: "not_found" };
  };

/** POST: adds the address to the business's list. The same POST again changes nothing more. */
export const unsubscribe =
  ({ emails, readToken }: Deps) =>
  async (token: string): Promise<UnsubscribeOutcome> => {
    const target = readToken(token);
    return target ? emails.unsubscribe(target.businessId, target.email) : { outcome: "not_found" };
  };
