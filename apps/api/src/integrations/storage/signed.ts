import { type SignedLink, StorageRefused, StorageUnavailable } from "./port";

/** Why Storage did not sign: step and status only, safe to log. */
interface Failure<Reason> {
  reason: Reason;
  step: string;
  status: number | undefined;
}

/** A signed link, or why Storage did not sign. */
export type Signed =
  | { ok: true; link: SignedLink }
  | { ok: false; failure: Failure<"refused" | "unavailable"> };

/** The same for an upload link, which Storage also refuses when the path has a file (B500). */
export type SignedUpload = Signed | { ok: false; failure: Failure<"already_there"> };

/** Turns Storage errors into a result, so a module's application never sees a vendor error. */
export async function signed(run: () => Promise<SignedLink>): Promise<SignedUpload> {
  try {
    return { ok: true, link: await run() };
  } catch (error) {
    if (!(error instanceof StorageRefused || error instanceof StorageUnavailable)) throw error;
    const { step, status } = error;
    if (error instanceof StorageUnavailable) {
      return { ok: false, failure: { reason: "unavailable", step, status } };
    }
    if (error.alreadyThere)
      return { ok: false, failure: { reason: "already_there", step, status } };
    return { ok: false, failure: { reason: "refused", step, status } };
  }
}

/** `signed` for a read link: only an upload can meet a file that is already there. */
export async function signedRead(run: () => Promise<SignedLink>): Promise<Signed> {
  const answer = await signed(run);
  if (answer.ok) return answer;
  const { failure } = answer;
  if (failure.reason !== "already_there") return { ok: false, failure };
  return { ok: false, failure: { ...failure, reason: "refused" } };
}
