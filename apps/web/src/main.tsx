// Entry: wires start() to React. The order and the fail fast rule live in start.ts (tested).
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { loadConfig } from "./config";
import { reportError, startErrorTracking } from "./features/error-tracking";
import { StartErrorPage } from "./features/start";
import { router } from "./router";
import { followSessionRun, SessionPage } from "./session-end";
// v4 theme first; the old tokens.css (unlayered) still wins, so screens look the same (B341).
import "@jovi/ui/web/styles.css";
import "./styles/base.css";
import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/dark.css";
import { start } from "./start";

const root = createRoot(document.getElementById("root") as HTMLElement, {
  // A page that could not be drawn: the router shows its error view, so it is no uncaught error.
  onCaughtError: (error) => {
    console.error(error);
    reportError(error);
  },
});

void start({
  load: async () => {
    const config = await loadConfig();
    void startErrorTracking(config);
    return config;
  },
  renderApp: () => {
    const page = followSessionRun();
    root.render(
      <StrictMode>
        <SessionPage page={page}>
          <RouterProvider router={router} />
        </SessionPage>
      </StrictMode>,
    );
  },
  renderError: () => root.render(<StartErrorPage />),
  log: (error) => console.error(error),
});
