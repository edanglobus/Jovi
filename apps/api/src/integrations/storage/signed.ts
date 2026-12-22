import { type SignedLink, StorageRefused, StorageUnavailable } from "./port";

/** A signed link, or why Storage did not sign: step and status only, safe to log. */
export type Signed =
  | { ok: true; link: SignedLink }
  | {
      ok: false;
      failure: { reason: "refused" | "unavailable"; step: string; status: number | undefined };
    };

/** Turns Storage errors into a result, so a module's application never sees a vendor error. */
export async function signed(run: () => Promise<SignedLink>): Promise<Signed> {
  try {
    return { ok: true, link: await run() };
  } catch (error) {
    if (!(error instanceof StorageRefused || error instanceof StorageUnavailable)) throw error;
    const reason = error instanceof StorageRefused ? "refused" : "unavailable";
    return { ok: false, failure: { reason, step: error.step, status: error.status } };
  }
}
