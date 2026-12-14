// Start: read config first, then render. Bad config shows one plain page and stops (fail fast).
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { loadConfig } from "./config";
import { StartErrorPage } from "./features/start";
import { router } from "./router";

const root = createRoot(document.getElementById("root") as HTMLElement);
const queryClient = new QueryClient();

loadConfig().then(
  () =>
    root.render(
      <StrictMode>
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </StrictMode>,
    ),
  (error: unknown) => {
    console.error(error);
    root.render(<StartErrorPage />);
  },
);
