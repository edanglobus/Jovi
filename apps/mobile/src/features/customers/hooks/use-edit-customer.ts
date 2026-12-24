// The Edit sheet's state and its one call (B507). Rules in ../customer-edit.ts.
import type { CustomerCard, EditCustomer } from "@jovi/shared";
import { haptic } from "@jovi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { api } from "../../auth";
import { type EditField, type EditProblems, editAsk, editFormOf, sendEdit } from "../customer-edit";
import { CUSTOMERS_KEY, customerCardKey } from "../customers-read";

export function useEditCustomer(
  opened: CustomerCard,
  { onClose, onRefused }: { onClose: () => void; onRefused: () => void },
) {
  const client = useQueryClient();
  // The customer as the sheet opened: a read behind it must not change what was typed.
  const [customer] = useState(opened);
  const [form, setForm] = useState(() => editFormOf(customer));
  const [problems, setProblems] = useState<EditProblems>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  // The ref stops a second tap before the button shows it is off.
  const sending = useRef(false);
  // What a Save with no clear answer sent.
  const unsure = useRef<ReadonlySet<EditField>>(new Set());
  const isOpen = useRef(true);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);

  const type = (field: EditField, text: string) => {
    setForm((now) => ({ ...now, [field]: text }));
    setProblems(({ [field]: _, ...others }) => others);
  };

  const send = async (body: EditCustomer) => {
    const { businessId, id } = customer;
    const outcome = await sendEdit(api.call, id, body);
    if (outcome.kind === "saved") {
      // Only over what is still held: after the screen or a sign out nobody is left to take it away.
      const key = customerCardKey(businessId, id);
      client.setQueryData(key, (held?: object) => held && outcome.customer);
      // The name is on Jobs, the calendar and Today too.
      void client.invalidateQueries();
    }
    if (outcome.kind === "refused") void client.invalidateQueries({ queryKey: CUSTOMERS_KEY });
    // Dragged away while it was sent: closing now would close the page behind.
    if (!isOpen.current) return;
    if (outcome.kind === "saved") {
      haptic("success");
      onClose();
    } else if (outcome.kind === "refused") onRefused();
    else if (outcome.kind === "problems") setProblems(outcome.problems);
    else {
      unsure.current = new Set([...unsure.current, ...outcome.unsure]);
      setFailed(outcome.text);
    }
  };

  const save = async () => {
    if (sending.current) return;
    const ask = editAsk(customer, form, unsure.current);
    if (ask.kind === "none") return onClose();
    setFailed(null);
    setProblems(ask.kind === "problems" ? ask.problems : {});
    if (ask.kind === "problems") return;
    sending.current = true;
    setIsSending(true);
    try {
      await send(ask.body);
    } finally {
      sending.current = false;
      setIsSending(false);
    }
  };

  return { form, problems, failed, isSending, type, save };
}
