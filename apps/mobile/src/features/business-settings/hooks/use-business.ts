// The Business settings page (B476): its four reads, each on its own. Rules in ../business.ts.
import { isRefused, type Refused } from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useSignedIn } from "../../auth";
import { useBusinessName } from "../../shell";
import { useTeamRead } from "../../team";
import { businessPage } from "../business";
import { accessOf } from "../read";
import { useIsOpen } from "./use-is-open";
import { refuseBusiness, useDetailsRead, useJobTypesRead, useSplitRead } from "./use-reads";

export function useBusiness(businessId: string) {
  const client = useQueryClient();
  const isOpen = useIsOpen();
  const signedIn = useSignedIn();
  const access = accessOf(businessId, signedIn?.businesses ?? {});
  const canOpen = access.business || access.team;
  const name = useBusinessName(signedIn?.userId ?? "", businessId, canOpen);
  const details = useDetailsRead(businessId, access.business);
  const split = useSplitRead(businessId, access.business && access.team);
  const jobTypes = useJobTypesRead(businessId, access.team);
  const team = useTeamRead(businessId, access.team);
  const [isPulled, setIsPulled] = useState(false);

  const { readAgain: readDetails } = details;
  const { readAgain: readSplit } = split;
  const { readAgain: readJobTypes } = jobTypes;
  const { readAgain: readTeam } = team;
  const readAll = useCallback(
    () => Promise.all([readDetails(), readSplit(), readJobTypes(), readTeam()]),
    [readDetails, readSplit, readJobTypes, readTeam],
  );
  useFocusEffect(
    useCallback(() => {
      void readAll();
    }, [readAll]),
  );

  const { data: business } = details.read;
  return {
    view: businessPage({
      businessId,
      name,
      access,
      reads: {
        details: details.read,
        split: split.read,
        jobTypes: jobTypes.read,
        team: team.read,
      },
    }),
    /** For the Settle-up day sheet; null while it is not read. */
    business: business && !isRefused(business) ? business : null,
    isPulled,
    pull: () => {
      setIsPulled(true);
      void readAll().finally(() => setIsPulled(false));
    },
    /** The Settle-up day save was refused, maybe after its sheet closed: nothing read before stays. */
    refuse: (refused: Refused) => {
      if (isOpen.current) void refuseBusiness(client, businessId, refused);
    },
    /** Only what failed. */
    retry: () => {
      for (const { read, readAgain } of [details, split, jobTypes, team]) {
        if (read.errorCode !== null) void readAgain();
      }
    },
  };
}
