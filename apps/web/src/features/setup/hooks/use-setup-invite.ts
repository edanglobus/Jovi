// Setup step 5 (B290, B472): where the invite step goes and what waits for Back. The form itself is
// features/ui's `useInvite`, the same as Team's (B479).
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useInvite } from "../../ui";
import { keep, keptOf } from "../kept";
import { SETUP_IMPORT_PATH, SETUP_TECHS_PATH } from "../setup-steps";

export function useSetupInvite(businessId: string) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [start] = useState(() => keptOf(client, businessId).invite);
  const invite = useInvite({ businessId, start });
  const { step, form } = invite;
  // Once it is sent, nothing typed waits.
  useEffect(() => {
    keep(client, businessId, { invite: step === "form" ? form : undefined });
  }, [client, businessId, step, form]);

  return {
    invite,
    back: () => void navigate({ to: SETUP_TECHS_PATH, search: { businessId } }),
    /** Skip for now and Continue. The link goes with the page. */
    leave: () => void navigate({ to: SETUP_IMPORT_PATH, search: { businessId } }),
  };
}
