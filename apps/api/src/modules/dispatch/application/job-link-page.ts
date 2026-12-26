// The page behind a job's link (B654): open it, accept, say no. The database decides what shows; the
// token and the cookie stay here, only their hashes go on.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link/b654.md
import { type OutboxDeliverer, REQUEST_DELIVER_MAX } from "../../../platform/outbox";
import type { JobLinkPageRepo, LinkPageView } from "./ports";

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
  };
}
export type JobLinkPage = ReturnType<typeof jobLinkPage>;
