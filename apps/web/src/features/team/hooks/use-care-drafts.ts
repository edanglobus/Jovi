// What an owner typed about a tech and hasn't saved (B624), kept while a job of theirs is open in the
// same panel or the panel is closed. In memory only, and gone with the page or the access.
// Spec: agent-os/specs/2026-12-26-0100-team-notes-days-off
import { useEffect, useRef, useState } from "react";
import type { DaysOffForm } from "../days-off";

export type CareDraft = {
  /** null: untouched, the saved notes show. */
  notes: string | null;
  daysOff: DaysOffForm | null;
};
const EMPTY: CareDraft = { notes: null, daysOff: null };

export type CareDrafts = {
  of: (businessId: string, userId: string) => CareDraft;
  keep: (businessId: string, userId: string, part: Partial<CareDraft>) => void;
};

export function careDrafts(): CareDrafts & { clear: () => void } {
  const kept = new Map<string, CareDraft>();
  const of = (businessId: string, userId: string) => kept.get(`${businessId} ${userId}`) ?? EMPTY;
  return {
    of,
    keep: (businessId, userId, part) => {
      kept.set(`${businessId} ${userId}`, { ...of(businessId, userId), ...part });
    },
    clear: () => kept.clear(),
  };
}

/** `onRefused`: tell it which business refused; one that isn't shown any more changes nothing. */
export function useCareDrafts(input: {
  businessId: string | null;
  isRefused: boolean;
  onLost: () => void;
}): { drafts: CareDrafts; onRefused: (businessId: string) => void } {
  const [drafts] = useState(careDrafts);
  const latest = useRef(input);
  useEffect(() => {
    latest.current = input;
    if (input.isRefused) drafts.clear();
  });
  return {
    drafts,
    onRefused: (businessId) => {
      if (latest.current.businessId !== businessId) return;
      drafts.clear();
      latest.current.onLost();
    },
  };
}
