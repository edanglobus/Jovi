// Entry: wires start() to React. The order and the fail fast rule live in start.ts (tested).
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { loadConfig } from "./config";
import { StartErrorPage } from "./features/start";
import { router } from "./router";
import { followSessionRun, SessionPage } from "./session-end";
// v4 theme first; the old tokens.css (unlayered) still wins, so screens look the same (B341).
import "@jovi/ui/web/styles.css";
import "./styles/base.css";
import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/compact.css";
import "./styles/dark.css";
import { start } from "./start";

const root = createRoot(document.getElementById("root") as HTMLElement);

void start({
  load: () => loadConfig(),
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
