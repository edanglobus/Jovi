// The page behind a job's link (B654): GET /j/{token}, POST its accept and decline. HTML, no login,
// outside /v1. The token in the address and a cookie of the browser are the only proof, so neither
// is ever logged: the access log keeps the route pattern only. GET changes nothing in the database,
// as preview robots open links.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link/b654.md
import { createHash } from "node:crypto";
import {
  acceptJobLink,
  declineJobLink,
  jobLinkDigitsFormSchema,
  jobLinkTokenSchema,
  MAX_PAGE_BODY_BYTES,
  showJobLink,
} from "@jovi/shared";
import type { Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import {
  type AppEnv,
  answerPage,
  formValue,
  orDownPage,
  type PageStatus,
  seePage,
  toHonoPath,
} from "../../../../platform/http";
import type { ErrorReporter } from "../../../../platform/monitoring";
import type { JobLinkPage } from "../../application/job-link-page";
import type { LinkPageState, LinkPageView } from "../../application/ports";
import { type DigitsForm, linkPageHtml, messageHtml, plain } from "./job-link.html";

export interface DispatchPagesDeps {
  jobLinkPage: JobLinkPage;
  /** 32 random bytes for a new browser's cookie. */
  newBrowserKey: () => string;
  /** The files module's door (app.ts). Null: no logo to show. */
  logoUrl: (businessId: string, logoId: string) => string | null;
  logoImageSources: () => string[];
  errorReporter: ErrorReporter;
}

const cookiePlace = { path: "/j", httpOnly: true, secure: true, sameSite: "Lax" } as const;
/** A cookie with no age dies with the browser, and the tech would lose the job overnight. */
const COOKIE_SECONDS = 180 * 24 * 60 * 60;
/** One per link, so two jobs live side by side; a hash, as the name must not give the token away. */
const cookieName = (token: string) =>
  `__Secure-jl_${createHash("sha256").update(token).digest("hex").slice(0, 16)}`;

/** The states that wait for the 4 digits. */
const isAsking = ({ state }: LinkPageView) => state === "waiting" || state === "new_browser";
/** The link still opens something, or says nothing about itself: its cookie stays. */
const keepsCookie: readonly LinkPageState[] = ["done", "other_browser", "not_found"];

const answer = (c: Context<AppEnv>, status: PageStatus, html: string, images: string[] = []) =>
  answerPage(c, status, html, { form: true, images });
const say = (c: Context<AppEnv>, words: (typeof plain)[keyof typeof plain]) =>
  answer(c, words.status, messageHtml(words));

export function mountDispatchPages(app: Hono<AppEnv>, deps: DispatchPagesDeps) {
  const { jobLinkPage: page } = deps;

  const logoOf = ({ business }: LinkPageView) =>
    business?.logoId ? deps.logoUrl(business.id, business.logoId) : null;

  const cookieOf = (c: Context<AppEnv>, token: string) => {
    const value = jobLinkTokenSchema.safeParse(getCookie(c, cookieName(token)));
    return value.success ? value.data : null;
  };

  /** `isPress`: a press never sets a cookie, so a browser that drops them always hears about it. */
  const keepCookie = (c: Context<AppEnv>, token: string, view: LinkPageView, isPress: boolean) => {
    const name = cookieName(token);
    if (isAsking(view) || view.state === "taken") {
      if (isPress) return;
      const value = cookieOf(c, token) ?? deps.newBrowserKey();
      setCookie(c, name, value, { ...cookiePlace, maxAge: COOKIE_SECONDS });
    } else if (!keepsCookie.includes(view.state) && getCookie(c, name) !== undefined) {
      deleteCookie(c, name, cookiePlace);
    }
  };

  const show = (
    c: Context<AppEnv>,
    token: string,
    view: LinkPageView,
    { status, ...form }: { status?: PageStatus } & Omit<DigitsForm, "path"> = {},
  ) => {
    keepCookie(c, token, view, c.req.method === "POST");
    const logoUrl = logoOf(view);
    const shown = linkPageHtml({ ...view, logoUrl }, { path: `/j/${token}`, ...form }, new Date());
    return answer(c, status ?? shown.status, shown.html, logoUrl ? deps.logoImageSources() : []);
  };

  const sayNoCookie = (c: Context<AppEnv>, view: LinkPageView) => {
    const logoUrl = logoOf(view);
    const shown = view.business ? { business: view.business, logoUrl } : undefined;
    const images = logoUrl ? deps.logoImageSources() : [];
    return answer(c, plain.noCookie.status, messageHtml(plain.noCookie, shown), images);
  };

  /** Checks the token at the edge; a database that is down answers a page, not JSON. */
  const withToken = async (c: Context<AppEnv>, work: (token: string) => Promise<Response>) => {
    const token = jobLinkTokenSchema.safeParse(c.req.param("token"));
    if (!token.success) return say(c, plain.badLink);
    return orDownPage(
      c,
      { name: "job link page", errorReporter: deps.errorReporter },
      () => work(token.data),
      () => say(c, c.req.method === "POST" ? plain.downOnPress : plain.down),
    );
  };

  /**
   * Beside SameSite=Lax. Not by Origin: our own no-referrer makes browsers send `Origin: null` on our
   * own form. No header at all is an older browser.
   */
  const withPress = (c: Context<AppEnv>, work: (token: string) => Promise<Response>) => {
    const site = c.req.header("sec-fetch-site");
    if (site === "cross-site" || site === "same-site") return say(c, plain.otherWebsite);
    return withToken(c, work);
  };

  /** The page with no form to press again, or null while it waits for digits. */
  const settled = (c: Context<AppEnv>, token: string, view: LinkPageView) => {
    if (view.state === "taken") return seePage(c, `/j/${token}`);
    return isAsking(view) ? null : show(c, token, view);
  };

  for (const { path } of [acceptJobLink, declineJobLink]) {
    app.use(
      toHonoPath(path),
      bodyLimit({ maxSize: MAX_PAGE_BODY_BYTES, onError: (c) => say(c, plain.tooBig) }),
    );
  }

  app.get(toHonoPath(showJobLink.path), (c) =>
    withToken(c, async (token) => show(c, token, await page.show(token, cookieOf(c, token)))),
  );

  app.post(toHonoPath(acceptJobLink.path), (c) =>
    withPress(c, async (token) => {
      const cookie = cookieOf(c, token);
      const form = jobLinkDigitsFormSchema.safeParse({ digits: await formValue(c, "digits") });
      if (cookie && form.success) {
        const view = await page.accept(token, cookie, form.data.digits);
        return settled(c, token, view) ?? show(c, token, view, { typed: form.data.digits });
      }
      // Nothing to try: a link that is over says so, whatever was sent with it.
      const view = await page.show(token, cookie);
      const over = settled(c, token, view);
      if (over) return over;
      if (cookie) return show(c, token, view, { isNotFour: true });
      return sayNoCookie(c, view);
    }),
  );

  app.post(toHonoPath(declineJobLink.path), (c) =>
    withPress(c, async (token) => {
      const view = await page.decline(token, cookieOf(c, token));
      // They just said it: not an old link that is over.
      return show(c, token, view, view.state === "said_no" ? { status: 200 } : {});
    }),
  );
}
