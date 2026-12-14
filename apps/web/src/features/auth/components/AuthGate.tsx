import { Navigate, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useWebPage } from "../hooks/use-session";
import { UsePhoneAppPage } from "../pages/auth-pages";

export const LOG_IN_PATH = "/log-in";

/** Guard on the root: signed out goes to log in, a tech gets "use the phone app". */
export function AuthGate({ children }: { children: ReactNode }) {
  const page = useWebPage();
  const path = useRouterState({ select: (state) => state.location.pathname });
  if (page === "loading") return null;
  if (page === "use_phone_app") return <UsePhoneAppPage />;
  if (page === "log_in" && path !== LOG_IN_PATH) return <Navigate to={LOG_IN_PATH} replace />;
  if (page === "owner" && path === LOG_IN_PATH) return <Navigate to="/" replace />;
  return children;
}
