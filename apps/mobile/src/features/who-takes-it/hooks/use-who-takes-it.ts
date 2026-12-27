// The sheet's read and its calls for one job (B377). Rules in ../view.ts and ../send.ts.
import { codeOf } from "@jovi/shared";
import { haptic } from "@jovi/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { router } from "expo-router";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AccessibilityInfo, Alert } from "react-native";
import { t } from "../../../i18n";
import { api, useSignedIn } from "../../auth";
import { assignedToast } from "../assigned-toast";
import { type WhoRead, whoReadOptions } from "../read";
import { canOpenWhoTakesIt } from "../routes";
import { createSendFlow } from "../send";
import { whoTakesItView } from "../view";

export const closeSheet = () => (router.canGoBack() ? router.back() : router.replace("/today"));

const jobTitle = (data: WhoRead | undefined) =>
  data ? t("whoTakesIt.jobTitle", { number: data.job.number, type: data.job.jobType.name }) : "";

function done(text: string) {
  haptic("success");
  closeSheet();
  // The message over the tabs says more, and is read once.
  AccessibilityInfo.announceForAccessibility(assignedToast.read()?.text ?? text);
}

export function useWhoTakesIt(businessId: string, jobId: string, isChange: boolean) {
  const signedIn = useSignedIn();
  const canOpen = canOpenWhoTakesIt(businessId, signedIn?.businesses ?? {});
  const client = useQueryClient();
  const reading = whoReadOptions({ call: api.call, businessId, jobId, canOpen });
  const read = useQuery(reading);
  // A late alert still names the job after the sheet closed and its read left the cache.
  const title = useRef("");
  title.current = jobTitle(read.data) || title.current;

  const customer = useRef<string | null>(null);
  customer.current = read.data?.job.customer?.name ?? customer.current;
  const selfId = signedIn?.userId ?? null;

  const [flow] = useState(() =>
    createSendFlow({
      call: api.call,
      newKey: randomUUID,
      client,
      businessId,
      jobId,
      holder: () => client.getQueryData(reading.queryKey)?.job ?? null,
      readHolder: async () => (await client.fetchQuery(reading).catch(() => null))?.job ?? null,
      jobTitle: () => title.current,
      done,
      sentTo: (tech) => {
        if (!tech) return assignedToast.clear();
        const { id, name } = tech;
        const who = customer.current ?? title.current;
        const text =
          id === selfId ? t("whoTakesIt.yours", { who }) : t("whoTakesIt.sentTo", { who, name });
        assignedToast.show(text, jobId, businessId);
      },
      alert: (heading, body) => Alert.alert(heading, body),
    }),
  );
  useEffect(() => {
    flow.open();
    return flow.leave;
  }, [flow]);
  const send = useSyncExternalStore(flow.subscribe, flow.state);

  const view = whoTakesItView({
    read: { isPending: read.isPending, data: read.data, errorCode: codeOf(read.error) },
    send,
    selfId,
    now: new Date(read.dataUpdatedAt),
    canOpen,
    isChange,
  });
  return { view, flow, isReading: read.isFetching, readAgain: () => void read.refetch() };
}
