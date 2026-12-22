import { Navigate, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { gateFor, LOG_IN_PATH } from "../auth-gate";
import { useWebPage } from "../hooks/use-session";
import { UsePhoneAppPage } from "../pages/auth-pages";

/**
 * Guard on the root: signed out goes to log in, a tech gets "use the phone app", no business yet
 * gets `setUp` (the setup feature's page, passed in by the root route: auth never imports it).
 */
export function AuthGate({ children, setUp }: { children: ReactNode; setUp: ReactNode }) {
  const page = useWebPage();
  // The page on screen, not the address: that one is already the next page while this one still
  // shows, and would mount an owner page signed out for a moment, reads and all (B390).
  const path = useRouterState({
    select: (state) => state.matches.at(-1)?.pathname ?? state.location.pathname,
  });
  const gate = gateFor(page, path);
  if (gate === "wait") return null;
  if (gate === "set_up") return setUp;
  if (gate === "use_phone_app") return <UsePhoneAppPage />;
  if (gate === "to_log_in") return <Navigate to={LOG_IN_PATH} replace />;
  if (gate === "to_home") return <Navigate to="/" replace />;
  return children;
}
