import { createRootRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { AuthGate } from "../features/auth";
import { SETUP_JOB_TYPES_PATH, SetUpBusinessPage } from "../features/setup";

function Root() {
  const navigate = useNavigate();
  // Setup step 1, once done, goes to step 2 (B285) with the business it made (B291).
  const toStep2 = (businessId: string) =>
    navigate({ to: SETUP_JOB_TYPES_PATH, search: { businessId } });
  return (
    <AuthGate setUp={<SetUpBusinessPage onDone={toStep2} />}>
      <Outlet />
    </AuthGate>
  );
}

export const rootRoute = createRootRoute({ component: Root });
