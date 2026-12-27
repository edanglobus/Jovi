// The page behind a job's link: open it, accept, say no (B654), move it, give it back (B655),
// close it (B656), ask for it on a link for anyone (B663). The database decides what shows; the token
// and the cookie stay here, only their hashes go on.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link (b654.md, b655.md, b656.md, b663.md)
import type { GiveBackReason, MovableStatus } from "@jovi/shared";
import { type OutboxDeliverer, REQUEST_DELIVER_MAX } from "../../../platform/outbox";
import {
  askAgain,
  type CloseAsk,
  type CloseCheck,
  type CloseForm,
  checkOf,
  type SeenNumbers,
} from "./job-link-close";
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

export interface CloseAnswer {
  view: LinkPageView;
  /** Null when the state of the view speaks for itself: closed now, or not to be closed. */
  check: CloseCheck | null;
  /** Why nothing was saved; null for a plain check. */
  ask: CloseAsk | null;
}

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
    /** I want this job, on a link for anyone (B663). Takes nothing: the owner picks. */
    ask: (
      token: string,
      cookie: string,
      who: { name: string; phone: string },
    ): Promise<LinkPageView> => page.ask(hashToken(token), hashToken(cookie), who),
    withdraw: (token: string, cookie: string): Promise<LinkPageView> =>
      page.withdraw(hashToken(token), hashToken(cookie)),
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
    /** What they keep and give with these amounts. Saves nothing. */
    checkClose: async (
      token: string,
      cookie: string | null,
      form: CloseForm,
    ): Promise<CloseAnswer> => {
      const shown: { check: CloseCheck | null } = { check: null };
      const view = await page.close(hashToken(token), cookie && hashToken(cookie), (job, now) => {
        shown.check = checkOf(form, job, now).check;
        return null;
      });
      return { view, check: shown.check, ask: null };
    },
    /** Saves only the numbers they saw, looked at again with the job locked. */
    close: async (
      token: string,
      cookie: string | null,
      form: CloseForm,
      seen: SeenNumbers,
      isConfirmed: boolean,
    ): Promise<CloseAnswer> => {
      const again: Pick<CloseAnswer, "check" | "ask"> = { check: null, ask: null };
      const view = await page.close(hashToken(token), cookie && hashToken(cookie), (job, now) => {
        const { check, money } = checkOf(form, job, now);
        const ask = askAgain(check, seen, isConfirmed);
        if (!ask) return money;
        Object.assign(again, { check, ask });
        return null;
      });
      // The owner's `job_closed` push goes out inside the request, as after a close in the app.
      if (view.state === "done") await outbox.deliverDue(REQUEST_DELIVER_MAX);
      return { view, ...again };
    },
  };
}
export type JobLinkPage = ReturnType<typeof jobLinkPage>;
