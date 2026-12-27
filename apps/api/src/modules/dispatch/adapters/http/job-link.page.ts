// The page behind a job's link: GET /j/{token}, POST its accept and decline (B654), its status, and
// the give-back page with its POST (B655), and the close: form, check, POST (B656). The presses of a link
// for anyone (B663) are in open-link.page.ts. HTML, no login, outside /v1. The token in the address and a
// cookie of the browser are the only proof, so neither is ever logged: the access log keeps the
// route pattern only. GET changes nothing in the database, as preview robots open links.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link (b654.md, b655.md, b656.md, b663.md)
import { createHash } from "node:crypto";
import {
  acceptJobLink,
  askJobLink,
  checkCloseJobLink,
  closeJobLink,
  declineJobLink,
  giveBackJobLink,
  jobLinkCloseFormSchema,
  jobLinkDigitsFormSchema,
  jobLinkGiveBackFormSchema,
  jobLinkSeenFormSchema,
  jobLinkStatusFormSchema,
  jobLinkTokenSchema,
  MAX_PAGE_BODY_BYTES,
  moveJobLink,
  reopenCheckJobLink,
  showCloseJobLink,
  showGiveBack,
  showJobLink,
  withdrawJobLink,
} from "@jovi/shared";
import type { Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import {
  type AppEnv,
  answerPage,
  formFields,
  formValue,
  orDownPage,
  type PageStatus,
  seePage,
  toHonoPath,
} from "../../../../platform/http";
import type { ErrorReporter } from "../../../../platform/monitoring";
import type { RateLimits } from "../../../../platform/rate-limit";
import type { CloseAnswer, JobLinkPage } from "../../application/job-link-page";
import type { LinkPageState, LinkPageView } from "../../application/ports";
import { linkPageHtml, type PageForm, plain } from "./job-link.html";
import {
  type CloseField,
  checkHtml,
  closeFields,
  closeFormHtml,
  type TypedClose,
} from "./job-link-close.html";
import { giveBackHtml, type ShownJob, tooLateHtml } from "./job-link-details.html";
import { messageHtml } from "./job-link-shell.html";
import { mountOpenLinkPages } from "./open-link.page";

export interface DispatchPagesDeps {
  jobLinkPage: JobLinkPage;
  /** 32 random bytes for a new browser's cookie. */
  newBrowserKey: () => string;
  /** The files module's door (app.ts). Null: no logo to show. */
  logoUrl: (businessId: string, logoId: string) => string | null;
  logoImageSources: () => string[];
  errorReporter: ErrorReporter;
  rateLimits: RateLimits;
  trustedProxyCount: number;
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
const keepsCookie: readonly LinkPageState[] = [
  "done",
  "other_browser",
  "not_found",
  "asked",
  "withdrawn",
];
/** Who asked waits here for the business to pick. */
const REFRESH_SECONDS = "60";

const answer = (c: Context<AppEnv>, status: PageStatus, html: string, images: string[] = []) =>
  answerPage(c, status, html, { form: true, images });
const say = (c: Context<AppEnv>, words: (typeof plain)[keyof typeof plain]) =>
  answer(c, words.status, messageHtml(words));

/** What was typed, to show again, and what it means. */
async function readCloseForm(c: Context<AppEnv>) {
  const posted = await formFields(c, closeFields);
  const form = jobLinkCloseFormSchema.safeParse(posted);
  const typed = Object.fromEntries(
    closeFields.map((field) => [field, posted[field] ?? ""]),
  ) as TypedClose;
  const wrong = new Set(form.error?.issues.map(({ path }) => path[0] as CloseField));
  return { typed, form, wrong };
}
const seenFields = jobLinkSeenFormSchema.keyof().options;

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
    if (isAsking(view) || view.state === "taken" || view.state === "open") {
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
    { status, ...form }: { status?: PageStatus } & Omit<PageForm, "path"> = {},
  ) => {
    const isPress = c.req.method === "POST";
    keepCookie(c, token, view, isPress);
    // Not on the answer of a press: the browser would ask for that address again.
    if (view.state === "asked" && !isPress) c.header("Refresh", REFRESH_SECONDS);
    const logoUrl = logoOf(view);
    const shown = linkPageHtml({ ...view, logoUrl }, { path: `/j/${token}`, ...form }, new Date());
    return answer(c, status ?? shown.status, shown.html, logoUrl ? deps.logoImageSources() : []);
  };

  /** Null while the job is not theirs: then the page of the state shows. */
  const jobOf = (view: LinkPageView) =>
    view.state === "taken" && view.business && view.facts && view.job
      ? { business: view.business, facts: view.facts, job: view.job, logoUrl: logoOf(view) }
      : null;

  const showReasons = (
    c: Context<AppEnv>,
    token: string,
    view: LinkPageView,
    isPickMissing = false,
  ) => {
    const shown = jobOf(view);
    if (!shown) return show(c, token, view);
    const path = `/j/${token}`;
    const images = shown.logoUrl ? deps.logoImageSources() : [];
    keepCookie(c, token, view, c.req.method === "POST");
    if (shown.job.status === "arrived") return answer(c, 409, tooLateHtml(shown, path), images);
    const html = giveBackHtml(shown, path, isPickMissing);
    return answer(c, isPickMissing ? 400 : 200, html, images);
  };

  /** `draw` null, or a job that is not at the door: the link's own page says how it is. */
  const showClose = (
    c: Context<AppEnv>,
    token: string,
    view: LinkPageView,
    draw: ((shown: ShownJob, path: string) => string) | null,
    status: PageStatus = 200,
  ) => {
    const path = `/j/${token}`;
    if (view.state !== "taken" && view.state !== "done") return show(c, token, view);
    const shown = jobOf(view);
    if (shown?.job.status !== "arrived" || !draw) return seePage(c, path);
    keepCookie(c, token, view, c.req.method === "POST");
    return answer(c, status, draw(shown, path), shown.logoUrl ? deps.logoImageSources() : []);
  };

  const showCheck = (
    c: Context<AppEnv>,
    token: string,
    { view, check, ask }: CloseAnswer,
    typed: TypedClose,
  ) =>
    showClose(
      c,
      token,
      view,
      check && ((shown, path) => checkHtml(shown, path, { check, ask, typed })),
      ask ? 409 : 200,
    );

  /** The form as it was typed, with what is wrong in it. */
  const showTyped = async (
    c: Context<AppEnv>,
    token: string,
    typed: TypedClose,
    wrong: ReadonlySet<CloseField> = new Set(),
  ) => {
    const view = await page.show(token, cookieOf(c, token));
    const draw = (shown: ShownJob, path: string) => closeFormHtml(shown, path, typed, wrong);
    return showClose(c, token, view, draw, wrong.size > 0 ? 400 : 200);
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

  for (const { path } of [
    acceptJobLink,
    declineJobLink,
    moveJobLink,
    giveBackJobLink,
    checkCloseJobLink,
    closeJobLink,
    askJobLink,
    withdrawJobLink,
  ]) {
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

  app.post(toHonoPath(moveJobLink.path), (c) =>
    withPress(c, async (token) => {
      const cookie = cookieOf(c, token);
      const form = jobLinkStatusFormSchema.safeParse({ status: await formValue(c, "status") });
      if (!form.success) {
        return show(c, token, await page.show(token, cookie), { isBadForm: true });
      }
      const view = await page.move(token, cookie, form.data.status);
      return settled(c, token, view) ?? show(c, token, view);
    }),
  );

  app.get(toHonoPath(showGiveBack.path), (c) =>
    withToken(c, async (token) =>
      showReasons(c, token, await page.show(token, cookieOf(c, token))),
    ),
  );

  app.post(toHonoPath(giveBackJobLink.path), (c) =>
    withPress(c, async (token) => {
      const cookie = cookieOf(c, token);
      const form = jobLinkGiveBackFormSchema.safeParse({ reason: await formValue(c, "reason") });
      if (!form.success) return showReasons(c, token, await page.show(token, cookie), true);
      const view = await page.giveBack(token, cookie, form.data.reason);
      // They just said it, also when the first answer got lost.
      if (view.state === "given_back") return show(c, token, view, { status: 200 });
      return showReasons(c, token, view);
    }),
  );

  app.get(toHonoPath(showCloseJobLink.path), (c) =>
    withToken(c, async (token) =>
      showClose(c, token, await page.show(token, cookieOf(c, token)), closeFormHtml),
    ),
  );

  // A tab the browser opens again asks for the check with GET, and its numbers are gone.
  app.get(toHonoPath(reopenCheckJobLink.path), (c) =>
    withToken(c, async (token) => seePage(c, `/j/${token}/close`)),
  );

  app.post(toHonoPath(checkCloseJobLink.path), (c) =>
    withPress(c, async (token) => {
      const { typed, form, wrong } = await readCloseForm(c);
      if ((await formValue(c, "change")) !== null) return showTyped(c, token, typed);
      if (!form.success) return showTyped(c, token, typed, wrong);
      const checked = await page.checkClose(token, cookieOf(c, token), form.data);
      return showCheck(c, token, checked, typed);
    }),
  );

  app.post(toHonoPath(closeJobLink.path), (c) =>
    withPress(c, async (token) => {
      const { typed, form, wrong } = await readCloseForm(c);
      if (!form.success) return showTyped(c, token, typed, wrong);
      const cookie = cookieOf(c, token);
      const seen = jobLinkSeenFormSchema.safeParse(await formFields(c, seenFields));
      if (!seen.success) {
        const checked = await page.checkClose(token, cookie, form.data);
        return showCheck(c, token, { ...checked, ask: "changed" }, typed);
      }
      const isConfirmed = (await formValue(c, "confirm_parts")) !== null;
      const closed = await page.close(token, cookie, form.data, seen.data, isConfirmed);
      // Back must not show the customer from the browser's memory. Not "cookies": ours opens the money.
      if (closed.view.state === "done") c.header("Clear-Site-Data", '"cache"');
      return showCheck(c, token, closed, typed);
    }),
  );

  mountOpenLinkPages(app, deps, {
    withPress,
    cookieOf,
    show,
    sayNoCookie,
    sayTooMany: (c) => say(c, plain.tooManyAsks),
  });
}
