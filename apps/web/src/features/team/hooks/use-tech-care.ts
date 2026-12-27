// The open tech's private notes, days off (B624) and location switch (B802). Mounted anew for each tech, so nothing typed for
// one shows on another. A 403 or 404 hides the team, as in use-member.
// Spec: agent-os/specs/2026-12-26-0100-team-notes-days-off
import { codeOf, isGoneCode, type TeamMember, type TimeOff } from "@jovi/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  membersQuery,
  type readMembers,
  removeDaysOff,
  saveDaysOff,
  saveLocation,
  saveNotes,
  teamKey,
} from "../api";
import {
  type DaysOffForm,
  type DaysOffProblems,
  daysOffErrorText,
  daysOffProblems,
  emptyDaysOff,
  withFirstDay,
  withLastDay,
} from "../days-off";
import { firstName, memberErrorText } from "../member";
import type { CareDrafts } from "./use-care-drafts";

type Input = {
  businessId: string;
  member: TeamMember;
  drafts: CareDrafts;
  /** The access is gone. */
  onRefused: (businessId: string) => void;
};

const codeText = (error: Error | null) => (error ? (codeOf(error) ?? "internal_error") : null);

export function useNotes({ businessId, member, drafts, onRefused }: Input) {
  const client = useQueryClient();
  const { userId } = member;
  const [typed, setTyped] = useState(() => drafts.of(businessId, userId).notes);
  const type = (notes: string | null) => {
    drafts.keep(businessId, userId, { notes });
    setTyped(notes);
  };
  const saved = member.notes ?? "";
  const mutation = useMutation({
    mutationFn: (notes: string) => saveNotes(businessId, userId, notes),
    // Notes about a person leave memory with the panel.
    gcTime: 0,
    onSuccess: ({ notes }, sent) => {
      client.setQueryData<Awaited<ReturnType<typeof readMembers>>>(
        membersQuery(businessId).queryKey,
        (list) =>
          list && {
            ...list,
            members: list.members.map((one) => (one.userId === userId ? { ...one, notes } : one)),
          },
      );
      // A read that left before this save must not bring the old notes back.
      void client.invalidateQueries({ queryKey: teamKey(businessId) });
      // What was typed while this was on its way stays. The draft knows it, also with the panel closed.
      if (drafts.of(businessId, userId).notes === sent) type(null);
    },
    onError: (error) => {
      if (isGoneCode(codeText(error))) onRefused(businessId);
    },
  });
  const text = typed ?? saved;
  const isChanged = text.trim() !== saved;
  const failed = codeText(mutation.error);
  return {
    text,
    isChanged,
    isBusy: mutation.isPending,
    isSaved: mutation.isSuccess && !isChanged,
    error: failed ? memberErrorText(failed) : undefined,
    onType: (next: string) => {
      type(next);
      if (!mutation.isPending) mutation.reset();
    },
    onSave: () => {
      if (isChanged && !mutation.isPending) mutation.mutate(text);
    },
  };
}
export type NotesView = ReturnType<typeof useNotes>;

/** Saved at the press: the button says what it does next. */
export function useLocationSwitch({ businessId, member, onRefused }: Omit<Input, "drafts">) {
  const client = useQueryClient();
  const isOn = member.locationOn === true;
  const mutation = useMutation({
    mutationFn: (locationOn: boolean) => saveLocation(businessId, member.userId, locationOn),
    // Awaited, so the button stays busy until the row says it.
    onSuccess: () => client.invalidateQueries({ queryKey: teamKey(businessId) }),
    onError: (error) => {
      if (isGoneCode(codeText(error))) onRefused(businessId);
    },
  });
  const failed = codeText(mutation.error);
  return {
    isOn,
    isBusy: mutation.isPending,
    error: failed ? memberErrorText(failed) : null,
    onPress: () => {
      if (!mutation.isPending) mutation.mutate(!isOn);
    },
  };
}

const doneWord = (added: boolean, removed: boolean) =>
  added ? ("saved" as const) : removed ? ("removed" as const) : null;

export function useDaysOff({ businessId, member, drafts, onRefused }: Input) {
  const client = useQueryClient();
  const [form, showForm] = useState(() => drafts.of(businessId, member.userId).daysOff);
  const setForm = (daysOff: DaysOffForm | null) => {
    drafts.keep(businessId, member.userId, { daysOff });
    showForm(daysOff);
  };
  const [problems, setProblems] = useState<DaysOffProblems | null>(null);
  const name = firstName(member);
  // Awaited, so a button stays busy until the list is new.
  const readAgain = () => client.invalidateQueries({ queryKey: teamKey(businessId) });
  const failedWith = (error: Error) => {
    if (isGoneCode(codeText(error))) onRefused(businessId);
  };
  const remove = useMutation({
    mutationFn: ({ id }: TimeOff) => removeDaysOff(businessId, id),
    gcTime: 0,
    onSuccess: readAgain,
    onError: failedWith,
  });
  const add = useMutation({
    mutationFn: (days: TimeOff) => saveDaysOff(businessId, days),
    gcTime: 0,
    onSuccess: async () => {
      await readAgain();
      setForm(null);
    },
    onError: failedWith,
  });
  const change = (next: DaysOffForm | null) => {
    setForm(next);
    setProblems(null);
    add.reset();
    remove.reset();
  };
  const addFailed = codeText(add.error);
  const removeFailed = codeText(remove.error);
  return {
    form,
    problems,
    isBusy: add.isPending || remove.isPending,
    /** The days are on their way: other days would be lost when they are saved. */
    isAdding: add.isPending,
    error: addFailed ? daysOffErrorText(addFailed, name) : null,
    removeError: removeFailed ? memberErrorText(removeFailed) : null,
    done: doneWord(add.isSuccess, remove.isSuccess && !form),
    onAdd: () => change(emptyDaysOff()),
    onCancel: () => change(null),
    onFirstDay: (day: string) => form && change(withFirstDay(form, day)),
    onLastDay: (day: string) => form && change(withLastDay(form, day)),
    onSave: () => {
      if (!form || add.isPending) return;
      const found = daysOffProblems(form, member.userId);
      setProblems(found);
      if (!found) add.mutate({ ...form, userId: member.userId });
    },
    onRemove: (days: TimeOff) => {
      if (remove.isPending) return;
      add.reset();
      remove.mutate(days);
    },
  };
}
export type DaysOffView = ReturnType<typeof useDaysOff>;
