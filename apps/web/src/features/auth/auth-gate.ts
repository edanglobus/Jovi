import { JOIN_PATH, LEGAL_PAGES } from "@jovi/shared";
import type { WebPage } from "./web-auth";

export const LOG_IN_PATH = "/log-in";
export const CREATE_ACCOUNT_PATH = "/create-account";

/** Pages anyone may open signed out (B275 adds create account). */
const PUBLIC_PATHS = [LOG_IN_PATH, CREATE_ACCOUNT_PATH];

/** Bare pages for whoever holds the link, signed in here or not: an invite (B478), legal (B325). */
const PAGES_FOR_ALL: string[] = [JOIN_PATH, LEGAL_PAGES.terms, LEGAL_PAGES.privacy];

/** Pages that stay light whatever look the person picked: signed out, log in and the pages for all (B672). */
export const isLightPage = (page: WebPage, path: string): boolean =>
  page === "log_in" || PUBLIC_PATHS.includes(path) || PAGES_FOR_ALL.includes(path);

export type Gate = "wait" | "use_phone_app" | "set_up" | "to_log_in" | "to_home" | "show";

/**
 * What the root guard does for a page at a path: signed out goes to log in, an owner leaves the
 * public pages, no business yet gets setup at any path (B275).
 */
export function gateFor(page: WebPage, path: string): Gate {
  if (PAGES_FOR_ALL.includes(path)) return "show";
  if (page === "loading") return "wait";
  if (page === "set_up") return "set_up";
  if (page === "use_phone_app") return "use_phone_app";
  const isPublic = PUBLIC_PATHS.includes(path);
  if (page === "log_in" && !isPublic) return "to_log_in";
  if (page === "owner" && isPublic) return "to_home";
  return "show";
}
