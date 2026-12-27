// A link for anyone (B663): the owner shares it in a group, people ask on its page, the owner reads who
// asked. The token leaves only in the answer: never log it.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link/b663.md
import { type MadeOpenLink, ok, type Result } from "@jovi/shared";
import type { JobLinksDeps } from "./job-links";
import { linkMessage } from "./link-message";
import type { JobRef, LinkOnce, OpenLinkRefusal, OpenLinksRepo } from "./ports";

export type OpenLinksDeps = Omit<JobLinksDeps, "links"> & { links: OpenLinksRepo };

export function openLinks({ links, newToken, hashToken, publicApiUrl, now }: OpenLinksDeps) {
  return {
    /** A repeat of the key gets a new token too: the first one can't be read again. */
    make: async (
      userId: string,
      to: JobRef & { techPercent: number },
      once: LinkOnce,
    ): Promise<Result<MadeOpenLink, OpenLinkRefusal>> => {
      const token = newToken();
      const made = await links.make(userId, { ...to, tokenHash: hashToken(token) }, once);
      if (!made.ok) return made;
      const { link, facts } = made.value;
      const url = `${publicApiUrl}/j/${token}`;
      return ok({
        openLink: link,
        url,
        message: linkMessage({ ...facts, url, isOpen: true }, now()),
      });
    },
    stop: links.stop,
    asks: links.asks,
    remove: links.remove,
  };
}
export type OpenLinks = ReturnType<typeof openLinks>;
