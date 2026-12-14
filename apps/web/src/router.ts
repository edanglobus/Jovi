// Code-based routes (no generated file). Each route lives in src/routes/ and stays thin.
import { createRouter } from "@tanstack/react-router";
import { indexRoute } from "./routes/index";
import { logInRoute } from "./routes/log-in";
import { rootRoute } from "./routes/root";

const routeTree = rootRoute.addChildren([indexRoute, logInRoute]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
