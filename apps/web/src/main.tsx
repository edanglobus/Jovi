// Entry: wires start() to React. The order and the fail fast rule live in start.ts (tested).
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { loadConfig } from "./config";
import { StartErrorPage } from "./features/start";
import { router } from "./router";
// v4 theme first; the old tokens.css (unlayered) still wins, so screens look the same (B341).
import "@jovi/ui/web/styles.css";
import "./styles/fonts.css";
import "./styles/tokens.css";
import { start } from "./start";

const root = createRoot(document.getElementById("root") as HTMLElement);
const queryClient = new QueryClient();

void start({
  load: () => loadConfig(),
  renderApp: () =>
    root.render(
      <StrictMode>
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </StrictMode>,
    ),
  renderError: () => root.render(<StartErrorPage />),
  log: (error) => console.error(error),
});
