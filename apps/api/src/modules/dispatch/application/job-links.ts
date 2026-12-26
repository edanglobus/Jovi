// Send a job by link to a person with no login (B653, ADR 0024). The database decides who and when;
// here the token and the message are made. The token leaves only in the answer: never log it.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link/b653.md
import { type JobLink, type MadeJobLink, ok, type Result } from "@jovi/shared";
import { linkMessage } from "./link-message";
import type { JobLinksRepo, LinkOnce, LinkRef, LinkRefusal, MadeLink, SendLinkTo } from "./ports";

export interface JobLinksDeps {
  links: JobLinksRepo;
  newToken: () => string;
  hashToken: (token: string) => string;
  /** Where the page of a link lives. */
  publicApiUrl: string;
  now: () => Date;
}

type Answer<T> = Promise<Result<T, LinkRefusal>>;

export function jobLinks({ links, newToken, hashToken, publicApiUrl, now }: JobLinksDeps) {
  /** A repeat of the key gets a new token too: the first one can't be read again. */
  const makeWith = async (
    save: (tokenHash: string) => Promise<Result<MadeLink, LinkRefusal>>,
  ): Answer<MadeJobLink> => {
    const token = newToken();
    const made = await save(hashToken(token));
    if (!made.ok) return made;
    const { link, facts } = made.value;
    const url = `${publicApiUrl}/j/${token}`;
    const taken = link.state === "accepted";
    return ok({ link, url, message: linkMessage({ ...facts, url, taken }, now()) });
  };

  return {
    send: (userId: string, to: SendLinkTo, once: LinkOnce) =>
      makeWith((tokenHash) => links.send(userId, { ...to, tokenHash }, once)),
    renew: (userId: string, link: LinkRef, once: LinkOnce) =>
      makeWith((tokenHash) => links.renew(userId, { ...link, tokenHash }, once)),
    list: (userId: string, job: { businessId: string; jobId: string }): Answer<JobLink[]> =>
      links.list(userId, job),
    stop: (userId: string, link: LinkRef): Answer<JobLink> => links.stop(userId, link),
  };
}
export type JobLinks = ReturnType<typeof jobLinks>;
