// The reads of the owner's Insights, one tech and the four parts (B461). Rules in ../insights.ts.
import { isRefused, type OwnerInsights } from "@jovi/shared";
import { hashKey, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api } from "../../auth";
import { useAppActive } from "../../shell";
import { comeBackRow } from "../customers-back";
import {
  type InsightsAccess,
  insightsPage,
  ownerMonthOptions,
  readOf,
  techOwnerOptions,
  techPhoneOptions,
} from "../insights";
import { moneyToActOnCard, moneyToActOnOptions } from "../money-to-act-on";
import { sameMonth } from "../own-pay";
import { useReturning } from "./use-customers-back";
import { useReadAgain } from "./use-read-again";

interface Who {
  userId: string;
  /** Null: the person may not see it, so nothing is asked. */
  access: InsightsAccess | null;
}

const NOWHERE: InsightsAccess = {
  businessId: "",
  canAddJob: false,
  canCall: false,
  canSeeCustomers: false,
};

/** One month of the business, or of one tech in it; `month` null: the running one. */
export function useOwnerMonth(options: Who & { month: string | null; techId?: string }) {
  const { userId, access, month, techId = null } = options;
  const { businessId } = access ?? NOWHERE;
  const client = useQueryClient();
  const isFront = useAppActive();
  const ask = {
    call: api.call,
    userId,
    businessId,
    canOpen: access !== null,
    isFront,
    techId,
  };
  const query = useQuery({
    ...ownerMonthOptions({ ...ask, month }),
    initialData: () =>
      sameMonth<OwnerInsights>(client, ownerMonthOptions({ ...ask, month: null }).queryKey, month),
  });
  const readAgain = useReadAgain(userId);
  return { read: readOf(query), isReading: query.isFetching, readAgain };
}

/** Unpaid money, estimates and customers who come back, asked only while a month shows; null: no card. */
function useToActOn({
  userId,
  access,
  month,
  earlier,
  isOn,
  isPageRefused,
}: Who & Record<"earlier" | "isOn" | "isPageRefused", boolean> & { month: string | null }) {
  const { businessId, canSeeCustomers } = access ?? NOWHERE;
  const isFront = useAppActive();
  const client = useQueryClient();
  const options = moneyToActOnOptions({
    call: api.call,
    userId,
    businessId,
    canOpen: isOn,
    isFront,
  });
  const money = readOf(useQuery(options));
  const isMoneyRefused = isRefused(money.data);
  const returning = useReturning({
    userId,
    access,
    month,
    isOn: isOn && !isMoneyRefused,
    isPageRefused: isPageRefused || isMoneyRefused,
  });
  const key = hashKey(options.queryKey);
  // The open page holds the read, so its last answer would stay. Reset, not removed: a removed one
  // is held until the page draws again. A read on its way is dropped too.
  useEffect(() => {
    if (isPageRefused) void client.resetQueries({ predicate: (one) => one.queryHash === key });
  }, [client, key, isPageRefused]);
  if (!isOn) return null;
  const comeBack = comeBackRow({ read: readOf(returning), earlier, canSeeCustomers });
  return moneyToActOnCard({ read: money, comeBack, earlier });
}

/** Insights and its months: the arrows ask another one. */
export function useInsights({ userId, access }: Who) {
  const [asked, setAsked] = useState<{ month: string | null; current: string | null }>({
    month: null,
    current: null,
  });
  const { read, ...rest } = useOwnerMonth({ userId, access, month: asked.month });
  const page = insightsPage({
    read,
    ...asked,
    canOpen: access !== null,
    canAddJob: access?.canAddJob ?? false,
    now: new Date(),
    me: userId,
  });
  const { body } = page;
  const isMonth = body.kind === "month";
  const earlier = isMonth && !body.isRunning;
  const toActOn = useToActOn({
    userId,
    access,
    month: asked.month,
    earlier,
    isOn: isMonth,
    isPageRefused: body.kind === "refused",
  });
  return {
    page,
    toActOn,
    /** The running month is asked without its name, so its answer is still there. */
    step: (month: string) =>
      setAsked({ month: month === page.running ? null : month, current: page.running }),
    ...rest,
  };
}

/** What the team says of the tech, from one read: the phone, or null while it is not known, and if they are the owner. */
export function useTechMember({ userId, access, techId }: Who & { techId: string }) {
  const { businessId, canCall } = access ?? NOWHERE;
  const isFront = useAppActive();
  const ask = { call: api.call, userId, businessId, techId, canOpen: canCall, isFront };
  const { data: phone = null } = useQuery(techPhoneOptions(ask));
  const { data: isOwner } = useQuery(techOwnerOptions(ask));
  return { phone, team: { canRead: canCall, isOwner } };
}
