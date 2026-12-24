// What setup ends with (B472), all of it read from the API, and the ways on.
import {
  getBusinessDetails,
  getBusinessSplit,
  isInviteExpired,
  listInvites,
  listJobTypes,
  valueOrThrow,
} from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { getApi } from "../../../api";
import { loadNewJob } from "../../new-job";
import { myLoginQuery } from "../../ui";
import { dropKept } from "../kept";

async function readSetup(businessId: string) {
  const api = getApi();
  const inPath = { params: { businessId } };
  const inQuery = { query: { businessId } };
  const [details, jobTypes] = await Promise.all([
    api.call(getBusinessDetails, inPath),
    api.call(listJobTypes, inQuery),
  ]);
  const { business } = valueOrThrow(details);
  const isAlone = business.worksAlone === true;
  // An owner who works alone was asked neither.
  const [split, invites] = await Promise.all([
    isAlone ? null : api.call(getBusinessSplit, inPath),
    isAlone ? null : api.call(listInvites, inQuery),
  ]);
  const now = new Date();
  return {
    business,
    isAlone,
    jobTypes: valueOrThrow(jobTypes).jobTypes,
    percent: split && valueOrThrow(split).split.defaultTechPercent,
    invited: invites
      ? valueOrThrow(invites).invites.flatMap((one) =>
          isInviteExpired(one, now) ? [] : [one.name],
        )
      : [],
  };
}
export type SetupAnswers = Awaited<ReturnType<typeof readSetup>>;

export function useSetupReady(businessId: string) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const { data: login } = useQuery(myLoginQuery);
  const read = useQuery({
    queryKey: ["setup", "ready", businessId],
    queryFn: () => readSetup(businessId),
    // Names leave memory with the page.
    staleTime: 0,
    gcTime: 0,
  });
  const [isNewJobOpen, setNewJobOpen] = useState(false);
  // The form is a file of its own: here before the press. A failure shows when it opens.
  useEffect(() => void loadNewJob().catch(() => undefined), []);
  const toToday = () => {
    dropKept(client, businessId);
    void navigate({ to: "/" });
  };
  return {
    name: login?.name ?? null,
    answers: read.data ?? null,
    hasFailed: read.isError && !read.isFetching && !read.data,
    retry: () => void read.refetch(),
    isNewJobOpen,
    openNewJob: () => setNewJobOpen(true),
    closeNewJob: () => {
      setNewJobOpen(false);
      toToday();
    },
    toToday,
  } as const;
}
