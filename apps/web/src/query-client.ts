// The page's TanStack Query client. It keeps the last data under an error, so after a refusal the names
// would show again on the next 500: a refused read loses its data here, for every page (B566).
// Spec: agent-os/specs/2026-12-24-1100-web-no-business
import { codeOf, isGoneCode } from "@jovi/shared";
import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { reportError } from "./features/error-tracking";

/** Tries after the first one, as TanStack Query's own default. */
const MORE_TRIES = 3;

const isRefusal = (error: unknown) => isGoneCode(codeOf(error));

export const createQueryClient = (): QueryClient =>
  new QueryClient({
    queryCache: new QueryCache({
      // Only this read: a job that is gone must not empty the list. The error stays.
      onError: (error, query) => {
        if (isRefusal(error)) query.setState({ data: undefined, dataUpdatedAt: 0 });
        reportError(error);
      },
    }),
    mutationCache: new MutationCache({ onError: (error) => reportError(error) }),
    defaultOptions: {
      queries: { retry: (failures, error) => !isRefusal(error) && failures < MORE_TRIES },
      // Offline a write fails at once and its screen says so. The default waits for the connection
      // with the button off, then sends it by itself (B604).
      mutations: { networkMode: "always" },
    },
  });
