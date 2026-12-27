// The two presses of a link for anyone (B663): POST /j/{token}/ask and /withdraw. The page itself is the
// GET of job-link.page.ts, which also gives the steps every press of a link shares.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link/b663.md
import { askJobLink, jobLinkAskFormSchema, withdrawJobLink } from "@jovi/shared";
import type { Context, Hono } from "hono";
import {
  type AppEnv,
  addressForLimits,
  clientIp,
  formFields,
  seePage,
  toHonoPath,
  UNKNOWN_IP,
} from "../../../../platform/http";
import { hashLinkToken } from "../../../../platform/link-token";
import { limiter, type RateLimits } from "../../../../platform/rate-limit";
import type { JobLinkPage } from "../../application/job-link-page";
import type { LinkPageView } from "../../application/ports";
import { type OpenField, type OpenForm, openFields } from "./open-link.html";

export interface LinkPressSteps {
  /** Refuses a press from another website and a token that is none. */
  withPress: (
    c: Context<AppEnv>,
    work: (token: string) => Promise<Response>,
  ) => Response | Promise<Response>;
  cookieOf: (c: Context<AppEnv>, token: string) => string | null;
  /** The page of the state. */
  show: (
    c: Context<AppEnv>,
    token: string,
    view: LinkPageView,
    form?: { open?: OpenForm },
  ) => Response;
  sayNoCookie: (c: Context<AppEnv>, view: LinkPageView) => Response;
  sayTooMany: (c: Context<AppEnv>) => Response;
}

/** A team on one Wi-Fi fits. The real limit is the 20 of a link. */
const ASKS_PER_HOUR = 10;

/** What was typed, to show again, and what is wrong in it. */
async function readAskForm(c: Context<AppEnv>) {
  const posted = await formFields(c, openFields);
  const form = jobLinkAskFormSchema.safeParse(posted);
  const typed = { name: posted.name ?? "", phone: posted.phone ?? "" };
  const wrong = new Set(form.error?.issues.map(({ path }) => path[0] as OpenField));
  return { form, typed, wrong };
}

export function mountOpenLinkPages(
  app: Hono<AppEnv>,
  deps: { jobLinkPage: JobLinkPage; rateLimits: RateLimits; trustedProxyCount: number },
  { withPress, cookieOf, show, sayNoCookie, sayTooMany }: LinkPressSteps,
) {
  const { jobLinkPage: page } = deps;
  const asks = limiter(deps.rateLimits, {
    name: "open_link_asks",
    limit: ASKS_PER_HOUR,
    windowMs: 60 * 60 * 1000,
  });

  /** An unknown address is not counted: many callers would share one key (B52). */
  const hasRoom = async (c: Context<AppEnv>, token: string) => {
    const address = addressForLimits(clientIp(c, deps.trustedProxyCount));
    return address === UNKNOWN_IP || asks.hit(`${address} ${hashLinkToken(token)}`);
  };

  /** Nothing to save: a link that is over says so, whatever was sent with it. */
  const askAgain = async (c: Context<AppEnv>, token: string, form: OpenForm) => {
    const cookie = cookieOf(c, token);
    const view = await page.show(token, cookie);
    if (view.state !== "open") return show(c, token, view);
    return cookie ? show(c, token, view, { open: form }) : sayNoCookie(c, view);
  };

  app.post(toHonoPath(askJobLink.path), (c) =>
    withPress(c, async (token) => {
      const cookie = cookieOf(c, token);
      const { form, typed, wrong } = await readAskForm(c);
      if (!cookie || !form.success) return askAgain(c, token, { typed, wrong });
      if (!(await hasRoom(c, token))) return sayTooMany(c);
      const view = await page.ask(token, cookie, form.data);
      return view.state === "asked" ? seePage(c, `/j/${token}`) : show(c, token, view);
    }),
  );

  app.post(toHonoPath(withdrawJobLink.path), (c) =>
    withPress(c, async (token) => {
      const cookie = cookieOf(c, token);
      const before = await page.show(token, cookie);
      if (!cookie || before.state === "withdrawn") return show(c, token, before);
      const view = await page.withdraw(token, cookie);
      return view.state === "withdrawn" ? seePage(c, `/j/${token}`) : show(c, token, view);
    }),
  );
}
