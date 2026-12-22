// Who is signed in, for the estimate page tests (B334). Its own file: the mock of the auth
// feature's use-session loads while the auth door does, so it must import nothing of the app.
// Never shipped.
import { act, useSyncExternalStore } from "react";

export const A = "0193b6a0-7c00-7000-8000-00000000000a";
export const B = "0193b6a0-7c00-7000-8000-00000000000b";
export const OWNER = ["job.view_all", "job.close", "customer.view", "job.assign", "team.manage"];

type Session = {
  page: "owner" | "log_in" | "use_phone_app";
  businesses: Record<string, string[]>;
  userId: string | null;
};
const owner = (): Session => ({ page: "owner", businesses: { [A]: OWNER }, userId: "owner-1" });
let session = owner();
const listeners = new Set<() => void>();
const useSession = () =>
  useSyncExternalStore(
    (changed) => {
      listeners.add(changed);
      return () => listeners.delete(changed);
    },
    () => session,
  );
export function resetSession() {
  session = owner();
}
export function signedIn(parts: Partial<Session>) {
  session = { ...session, ...parts };
  act(() => {
    for (const listener of listeners) listener();
  });
}
export const fakeSession = {
  useWebPage: () => useSession().page,
  useBusinesses: () => useSession().businesses,
  useUserId: () => useSession().userId,
};
