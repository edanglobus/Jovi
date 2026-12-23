// Setup's invite step (B290): which business, Skip and Done. The form itself is features/ui's
// `useInvite`, the same as Team's (B479). The business is the search's `businessId` (or the only
// one) with `team.manage` (B291): display only, the API checks.
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect } from "react";
import { useBusinesses } from "../../auth";
import { useInvite } from "../../ui";
import { type SetupSearch, setupBusiness } from "../setup-steps";

export function useSetupInvite() {
  const wanted = (useSearch({ strict: false }) as SetupSearch).businessId;
  const businessId = setupBusiness(useBusinesses(), wanted, "team.manage");
  const navigate = useNavigate();
  const invite = useInvite({ businessId });

  // No business to invite into: nothing to do here (the API would refuse anyway).
  useEffect(() => {
    if (businessId === null) void navigate({ to: "/" });
  }, [businessId, navigate]);

  return {
    invite,
    /** Skip and Done: the link goes with the form. */
    leave: () => {
      invite.reset();
      void navigate({ to: "/" });
    },
  };
}
