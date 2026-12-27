// Sends errors to Sentry (ADR 0005). Sentry's code loads on its own after the app, so the first load stays
// small; errors before that wait. Without a DSN nothing loads. Never throws: it must not break the app.
import { type AppConfig, codeOf } from "@jovi/shared";
import { appBuild } from "../../build-info";
import type { Send } from "./sentry";

/** Errors kept while Sentry's code loads. More at once say the same. */
const MAX_WAITING = 10;

let isOn = false;
let send: Send | undefined;
let waiting: unknown[] = [];

/** Reports an error nobody expected. An answer of the API is none: the API reports its own. */
export function reportError(error: unknown): void {
  if (!isOn || codeOf(error) !== null) return;
  if (send) send(error);
  else if (waiting.length < MAX_WAITING) waiting.push(error);
}

type StartConfig = Pick<AppConfig, "EXPO_PUBLIC_SENTRY_DSN" | "EXPO_PUBLIC_APP_ENV">;

/** Call once, with the config. The app does not wait for it. */
export async function startErrorTracking(config: StartConfig): Promise<void> {
  const dsn = config.EXPO_PUBLIC_SENTRY_DSN;
  if (!dsn || isOn) return;
  isOn = true;
  // `error` is null for a script of another origin, like a browser extension.
  window.addEventListener("error", ({ error }) => error && reportError(error));
  window.addEventListener("unhandledrejection", ({ reason }) => reportError(reason));
  try {
    const { createSentry } = await import("./sentry");
    send = createSentry({
      dsn,
      environment: config.EXPO_PUBLIC_APP_ENV,
      release: appBuild().commit,
    });
    for (const error of waiting) send(error);
  } catch {
    // No network or a blocked file: this page goes on without reports.
    isOn = false;
  }
  waiting = [];
}
