import { getWebAuth } from "../auth";

/** Asked after a wait: has the person of now logged out? Then the page is the next person's (B390). */
export function watchSession(): () => boolean {
  const { sessionRun } = getWebAuth();
  const run = sessionRun.current();
  return () => sessionRun.current() !== run;
}
