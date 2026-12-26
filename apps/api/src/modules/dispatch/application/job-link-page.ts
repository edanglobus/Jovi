// The page behind a job's link: open it, accept, say no (B654), move it, give it back (B655). The
// database decides what shows; the token and the cookie stay here, only their hashes go on.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link (b654.md, b655.md)
import type { GiveBackReason, MovableStatus } from "@jovi/shared";
import { type OutboxDeliverer, REQUEST_DELIVER_MAX } from "../../../platform/outbox";
import type { JobLinkPageRepo, LinkPageView } from "./ports";

/**
 * What the page shows and the job keeps for the owner to read. The form sends the key, so no typed text
 * reaches them, and new words change no old job.
 */
export const giveBackWords: Record<GiveBackReason, string> = {
  late: "I’m running late",
  not_my_work: "It’s not my kind of work",
  no_part: "I don’t have the part or tool",
  other: "Something else",
};

export interface JobLinkPageDeps {
  page: JobLinkPageRepo;
  outbox: Pick<OutboxDeliverer, "deliverDue">;
  hashToken: (token: string) => string;
}

export function jobLinkPage({ page, outbox, hashToken }: JobLinkPageDeps) {
  /** Changes nothing: preview robots open links. */
  const show = (token: string, cookie: string | null): Promise<LinkPageView> =>
    page.show(hashToken(token), cookie && hashToken(cookie));

  return {
    show,
    accept: async (token: string, cookie: string, digits: string): Promise<LinkPageView> => {
      const view = await page.accept(hashToken(token), hashToken(cookie), digits);
      // The owner's "job taken" push goes out inside the request, as after an accept in the app.
      if (view.state === "taken") await outbox.deliverDue(REQUEST_DELIVER_MAX);
      return view;
    },
    decline: async (token: string, cookie: string | null): Promise<LinkPageView> => {
      const view = await page.decline(hashToken(token));
      // A no asks for no cookie, so of a taken job it can't tell whose browser this is.
      return cookie && view.state === "other_browser" ? show(token, cookie) : view;
    },
    /** The timer sends the customer's email, as after a status in the app. */
    move: (token: string, cookie: string | null, status: MovableStatus): Promise<LinkPageView> =>
      page.move(hashToken(token), cookie && hashToken(cookie), status),
    /** Still `taken` in the answer: they had arrived, and nothing changed. */
    giveBack: async (
      token: string,
      cookie: string | null,
      reason: GiveBackReason,
    ): Promise<LinkPageView> => {
      const view = await page.giveBack(
        hashToken(token),
        cookie && hashToken(cookie),
        giveBackWords[reason],
      );
      // The office push goes out inside the request, as after a hand back in the app.
      if (view.state === "given_back") await outbox.deliverDue(REQUEST_DELIVER_MAX);
      return view;
    },
  };
}
export type JobLinkPage = ReturnType<typeof jobLinkPage>;
