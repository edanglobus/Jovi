// What a person leaves on the page goes when their session ends (B390): saved reads, New job
// drafts and the state of the mounted pages.
// Spec: agent-os/specs/2026-12-22-1100-clear-reads-on-sign-out
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useSyncExternalStore } from "react";
import { getWebAuth } from "./features/auth";
import { clearDrafts } from "./features/new-job";

/** Call once per page, after config loaded. */
export function followSessionRun() {
  const { sessionRun } = getWebAuth();
  let client = new QueryClient();
  sessionRun.onEnd(() => {
    // Clear stops its retries and polls; a new one, so a late write lands in no one's reads.
    client.clear();
    client = new QueryClient();
    clearDrafts(sessionStorage);
  });
  return { sessionRun, client: () => client };
}

/** Mounts the page again for each run: a mounted read keeps its old client and rows. */
export function SessionPage({
  page,
  children,
}: {
  page: ReturnType<typeof followSessionRun>;
  children: ReactNode;
}) {
  const run = useSyncExternalStore(page.sessionRun.subscribe, page.sessionRun.current);
  return (
    <QueryClientProvider key={run} client={page.client()}>
      {children}
    </QueryClientProvider>
  );
}
