import { Navigate, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { gateFor, LOG_IN_PATH } from "../auth-gate";
import { useWebPage } from "../hooks/use-session";
import { UsePhoneAppPage } from "../pages/auth-pages";

/** Guard on the root: signed out goes to log in, a tech gets "use the phone app". */
export function AuthGate({ children }: { children: ReactNode }) {
  const page = useWebPage();
  const path = useRouterState({ select: (state) => state.location.pathname });
  const gate = gateFor(page, path);
  if (gate === "wait") return null;
  if (gate === "use_phone_app") return <UsePhoneAppPage />;
  if (gate === "to_log_in") return <Navigate to={LOG_IN_PATH} replace />;
  if (gate === "to_home") return <Navigate to="/" replace />;
  return children;
}
