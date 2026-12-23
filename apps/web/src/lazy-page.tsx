// A section's page as a file of its own (B484), and what shows when that file can't load: an old
// tab after a deploy asks for a file the server no longer has, so the page reloads once.
import {
  ErrorComponent,
  type ErrorComponentProps,
  lazyRouteComponent,
} from "@tanstack/react-router";
import { type ComponentType, useEffect, useState } from "react";
import { ErrorState, LoadingState } from "./features/ui";

/** No second automatic reload within this time: a file that stays gone must not loop. */
const RELOAD_AGAIN_AFTER_MS = 10 * 60_000;
/** When this tab last reloaded by itself, in ms. */
const RELOAD_KEY = "jovi.page-reload";
/** A dialog that may hold typed text, such as New job. */
const OPEN_FORM = ["dialog", "alertdialog"]
  .map((role) => `[role="${role}"] :is(input, textarea, select)`)
  .join(", ");

/** A section's file could not load. Its own name, so TanStack's reload does not see it. */
class PageLoadError extends Error {
  constructor(cause: unknown) {
    super("A page's file could not load", { cause });
    this.name = "PageLoadError";
  }
}

/** The page `name` of a page file, loaded when its route opens or its link is pointed at. */
export function lazyPage<Name extends string>(
  load: () => Promise<Record<Name, ComponentType>>,
  name: Name,
) {
  return lazyRouteComponent(
    () =>
      load().catch((cause: unknown) => {
        throw new PageLoadError(cause);
      }),
    name,
  );
}

// React mounts the error view twice: the second mount must see that the reload is on its way.
let isReloading = false;

/** Reloads the page unless it did so lately, is offline or a form is open. Says if it reloads. */
function reloadOnce(): boolean {
  if (isReloading) return true;
  if (!navigator.onLine || document.querySelector(OPEN_FORM)) return false;
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? Number.NEGATIVE_INFINITY);
    if (Date.now() - last < RELOAD_AGAIN_AFTER_MS) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    // With no mark of this reload the next page could not know to stop.
    return false;
  }
  isReloading = true;
  window.location.reload();
  return true;
}

function PageFileGone() {
  const [canReload, setCanReload] = useState(true);
  // In an effect: a check while rendering spends the one reload without doing it.
  useEffect(() => setCanReload(reloadOnce()), []);
  return canReload ? <LoadingState /> : <ErrorState onRetry={() => window.location.reload()} />;
}

/** The router's error view. Any error but a missing file keeps TanStack's own. */
export function PageError({ error }: ErrorComponentProps) {
  return error instanceof PageLoadError ? <PageFileGone /> : <ErrorComponent error={error} />;
}
