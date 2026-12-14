import type { WebPage } from "./web-auth";

export const LOG_IN_PATH = "/log-in";

export type Gate = "wait" | "use_phone_app" | "to_log_in" | "to_home" | "show";

/** What the root guard does for a page at a path: signed out goes to log in, an owner leaves it. */
export function gateFor(page: WebPage, path: string): Gate {
  if (page === "loading") return "wait";
  if (page === "use_phone_app") return "use_phone_app";
  if (page === "log_in" && path !== LOG_IN_PATH) return "to_log_in";
  if (page === "owner" && path === LOG_IN_PATH) return "to_home";
  return "show";
}
