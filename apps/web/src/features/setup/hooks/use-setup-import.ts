// Setup step 6 (B857): on to the import page, or past it.
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { IMPORT_JOBS_PATH } from "../../imports";
import { keptOf } from "../kept";
import { SETUP_INVITE_PATH, SETUP_READY_PATH, SETUP_TECHS_PATH } from "../setup-steps";

export function useSetupImport(businessId: string) {
  const navigate = useNavigate();
  const client = useQueryClient();
  return {
    toImport: () =>
      void navigate({ to: IMPORT_JOBS_PATH, search: { businessId, from: "setup" as const } }),
    skip: () => void navigate({ to: SETUP_READY_PATH, search: { businessId } }),
    /** Who works alone never saw the invite step. */
    back: () =>
      void navigate({
        to: keptOf(client, businessId).skippedInvite ? SETUP_TECHS_PATH : SETUP_INVITE_PATH,
        search: { businessId },
      }),
  };
}
