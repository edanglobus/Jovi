// The customer lookup by phone. Its details are filled into the form once, and taken out again when
// this person may no longer see the customer (B700).
// Spec: agent-os/specs/2026-12-26-1130-refusal-forgets-customer
import { codeOf, isGoneCode } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import {
  type Dispatch,
  type RefObject,
  type SetStateAction,
  useEffect,
  useRef,
  useState,
} from "react";
import { readCustomer } from "../api";
import { readDraft, saveDraft } from "../draft-store";
import { fillFromCustomer, lookupPhone, type NewJobDraft, withoutFilled } from "../form";

/** Without the action the lookup is off, so it never answers with a refusal. */
const isHiddenFrom = (canLookup: boolean, error: unknown) =>
  !canLookup || isGoneCode(codeOf(error));

export function useCustomer({
  canLookup,
  draft,
  setDraft,
  setSaved,
  isSlotOnly,
  userId,
  businessId,
}: {
  canLookup: boolean;
  draft: NewJobDraft;
  setDraft: Dispatch<SetStateAction<NewJobDraft>>;
  setSaved: (saved: "saved" | "refused") => void;
  /** Only looked at so far: the kept draft stays without the slot. */
  isSlotOnly: RefObject<boolean>;
  userId: string;
  businessId: string;
}) {
  const phone = lookupPhone(draft.phone);
  const lookup = useQuery({
    queryKey: ["newJob", "lookup", businessId, phone],
    queryFn: () => readCustomer(businessId, phone ?? ""),
    enabled: canLookup && phone !== null,
  });
  const customer = phone !== null && canLookup ? (lookup.data ?? null) : null;
  // Fill once per looked-up customer, so clearing a filled field is not undone. With them gone, again.
  const filledFor = useRef<string | null>(null);
  useEffect(() => {
    if (filledFor.current === (customer?.id ?? null)) return;
    filledFor.current = customer?.id ?? null;
    if (!customer) return;
    setDraft((current) => {
      const next = fillFromCustomer(current, customer);
      if (!isSlotOnly.current) {
        setSaved(saveDraft(sessionStorage, userId, businessId, next) ? "saved" : "refused");
      }
      return next;
    });
  }, [customer, userId, businessId, setDraft, setSaved, isSlotOnly]);

  // The customer may no longer be seen. Set during render, so no draw shows the name.
  const [forgotten, setForgotten] = useState(0);
  if (isHiddenFrom(canLookup, lookup.error) && draft.filled.length > 0) {
    setDraft(withoutFilled(draft));
    setForgotten(forgotten + 1);
  }
  useEffect(() => {
    // Not by the error: with the phone gone too, the lookup is off before this runs.
    if (forgotten === 0) return;
    filledFor.current = null;
    // The saved one, not the form's: a slot only looked at is not in it.
    const kept = readDraft(sessionStorage, userId, businessId);
    if (kept) saveDraft(sessionStorage, userId, businessId, withoutFilled(kept));
  }, [forgotten, userId, businessId]);

  // Not while offline: then there is no answer to wait for.
  return { customer, isLooking: lookup.isLoading };
}
