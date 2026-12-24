// One edit page of Business settings (B476): what is typed, one Save at a time, and the way back. Rules
// in ../edit.ts. What is typed lives only while the page is open.
import {
  type ApiResult,
  isRefused,
  refusedOf,
  setBusinessSplit,
  shareOf,
  stepShare,
  updateBusinessDetails,
} from "@jovi/shared";
import { type QueryKey, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { api, useSignedIn } from "../../auth";
import { useTeamRead } from "../../team";
import type { EditPart } from "../business";
import {
  detailsChange,
  type EditState,
  editView,
  saveFailure,
  shareChange,
  type Typed,
} from "../edit";
import { accessOf, detailsKey, splitKey } from "../read";
import { usePlaceSearch } from "./use-place-search";
import { useDetailsRead, useSplitRead } from "./use-reads";

type Failure = Extract<ApiResult<unknown>, { ok: false }>;

const EMPTY: EditState = { typed: {}, errors: {}, problem: null, locked: false };

export const backToBusiness = (businessId: string) =>
  router.canGoBack() ? router.back() : router.replace(`/business/${businessId}`);

const only = <T, U>(answer: ApiResult<T>, pick: (value: T) => U): ApiResult<U> =>
  answer.ok ? { ok: true, value: pick(answer.value) } : answer;

export function useBusinessEdit(businessId: string, part: EditPart) {
  const client = useQueryClient();
  const access = accessOf(businessId, useSignedIn()?.businesses ?? {});
  const isShare = part === "share";
  const canOpen = access.business && (access.team || !isShare);
  const details = useDetailsRead(businessId, canOpen && !isShare);
  const split = useSplitRead(businessId, canOpen && isShare);
  const team = useTeamRead(businessId, canOpen && isShare);
  const [state, setState] = useState(EMPTY);
  const { typed } = state;
  const search = usePlaceSearch(businessId, canOpen ? (typed.search ?? "") : "");
  // Stops a second press before React shows `locked`, and any press once the page goes back.
  const isBusy = useRef(false);
  const isOpen = useRef(true);
  /** Fields sent with no clear answer: they may be saved. */
  const unsure = useRef(new Set<string>());
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);

  const view = editView({
    part,
    canOpen,
    details: details.read,
    split: split.read,
    team: team.read,
    search,
    state,
  });

  const set = (values: Typed) => {
    if (isBusy.current) return;
    setState((now) => ({
      ...now,
      typed: { ...now.typed, ...values },
      errors: Object.fromEntries(
        Object.entries(now.errors).filter(([field]) => !(field in values)),
      ),
      problem: null,
    }));
  };

  function planShare() {
    const { data: saved } = split.read;
    if (!saved || isRefused(saved)) return null;
    const change = shareChange(typed, saved.defaultTechPercent, unsure.current);
    if ("errors" in change) return change;
    if (!change.body) return "unchanged";
    const { body } = change;
    const input = { params: { businessId }, body };
    return {
      body,
      key: splitKey(businessId),
      send: async () => only(await api.call(setBusinessSplit, input), (value) => value.split),
    };
  }

  function planDetails(detailsPart: Exclude<EditPart, "share">) {
    const { data: saved } = details.read;
    if (!saved || isRefused(saved)) return null;
    const change = detailsChange(detailsPart, { typed, saved, unsure: unsure.current });
    if ("errors" in change) return change;
    if (!change.body) return "unchanged";
    const { body } = change;
    const input = { params: { businessId }, body };
    return {
      body,
      key: detailsKey(businessId),
      send: async () =>
        only(await api.call(updateBusinessDetails, input), (value) => value.business),
    };
  }

  const leave = () => {
    isBusy.current = true;
    // The person may have gone back while the save was on its way.
    if (isOpen.current) backToBusiness(businessId);
  };

  /** The page stays: with a line and what was typed, or refused with nothing. */
  function stay(answer: Failure | null, plan: { key: QueryKey; body: object }) {
    isBusy.current = false;
    const refused = answer && refusedOf(answer);
    if (refused) {
      // Closed: the person may have signed out, so nothing of this business is kept.
      if (isOpen.current) client.setQueryData(plan.key, refused);
      return setState(EMPTY);
    }
    const { errors, problem, isUnsure } = saveFailure(answer);
    if (isUnsure) {
      for (const field of Object.keys(plan.body)) unsure.current.add(field);
      void client.invalidateQueries({ queryKey: plan.key });
    }
    setState((now) => ({ ...now, errors, problem, locked: false }));
  }

  const save = async () => {
    if (isBusy.current || view.kind !== "ready") return;
    const plan = part === "share" ? planShare() : planDetails(part);
    if (!plan) return;
    if (plan === "unchanged") return leave();
    if ("errors" in plan) return setState((now) => ({ ...now, errors: plan.errors }));

    isBusy.current = true;
    setState((now) => ({ ...now, errors: {}, problem: null, locked: true }));
    const answer = await plan.send().catch(() => null);
    if (!answer?.ok) return stay(answer, plan);
    if (isOpen.current) client.setQueryData(plan.key, answer.value);
    void client.invalidateQueries();
    leave();
  };

  return {
    view,
    set,
    /** The Tech share page's − and +: from what is typed, else from the saved share. */
    step: (by: 1 | -1) => {
      const { data } = split.read;
      if (isBusy.current || !data || isRefused(data)) return;
      const saved = data.defaultTechPercent;
      setState((now) => {
        const from = shareOf(now.typed.percent ?? "") ?? saved;
        return { ...now, typed: { percent: String(stepShare(from, by)) }, problem: null };
      });
    },
    save,
    readAgain: () => void (isShare ? split : details).readAgain(),
  };
}
