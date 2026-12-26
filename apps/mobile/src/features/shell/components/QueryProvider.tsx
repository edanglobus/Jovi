// Server data for every screen goes through TanStack Query (standards/mobile/features.md).
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useEffect, useRef } from "react";
import { useSignedIn } from "../../auth";
import { FRESH_READ_MS } from "../refused-lists";

// One try more on failure; the API answers fast or not at all. Data is fresh for 30 s.
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: FRESH_READ_MS } },
});

export function QueryProvider({ children }: { children: ReactNode }) {
  const userId = useSignedIn()?.userId ?? null;
  const shownFor = useRef(userId);
  // A new person (or nobody) on this phone: drop every cached answer, so customer details
  // never reach the next person who signs in.
  useEffect(() => {
    if (shownFor.current === userId) return;
    shownFor.current = userId;
    queryClient.clear();
  }, [userId]);
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
