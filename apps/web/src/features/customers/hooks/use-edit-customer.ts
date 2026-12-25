// Edit customer in the panel (B620): the form, one save at a time, then every list with their name reads
// again. The rules are shared with the phone: customerEditAsk.
import {
  type CustomerCard,
  type CustomerEditField,
  type CustomerEditForm,
  type CustomerEditPath,
  type CustomerEditProblem,
  type CustomerEditProblems,
  customerEditAsk,
  customerEditForm,
  type EditCustomer,
  type PropertyForm,
} from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { t } from "../../../i18n";
import { useFieldFocus } from "../../ui";
import { saveCustomer } from "../api";

type ProblemTexts = Partial<Record<CustomerEditPath, string>>;
const problemTexts = (problems: CustomerEditProblems): ProblemTexts =>
  Object.fromEntries(
    (Object.entries(problems) as [CustomerEditPath, CustomerEditProblem][]).map(
      ([path, problem]) => [path, t(`customers.edit.${problem}`)],
    ),
  );

/** `card`: the customer as the form opened; a read behind it must not change what was typed. */
export function useEditCustomer(card: CustomerCard, onDone: () => void) {
  const client = useQueryClient();
  const [customer] = useState(card);
  const [form, setForm] = useState(() => customerEditForm(customer));
  const [problems, setProblems] = useState<ProblemTexts>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  // State comes too late for the second of two quick presses.
  const sending = useRef(false);
  // What a save with no clear answer sent.
  const unsure = useRef<ReadonlySet<CustomerEditField>>(new Set());
  const { root, focusOn } = useFieldFocus();

  const refuse = (texts: ProblemTexts) => {
    setProblems(texts);
    focusOn(Object.keys(texts)[0] ?? "");
  };

  async function send(body: EditCustomer) {
    const outcome = await saveCustomer(customer.id, body);
    switch (outcome.kind) {
      case "saved":
        // The answer first: another edit right away must start from it, or it would undo this one.
        client.setQueryData(
          ["customers", "one", customer.businessId, customer.id],
          outcome.customer,
        );
        // The name is on Jobs, the calendar and Today too.
        void client.invalidateQueries();
        onDone();
        return;
      case "refused":
        void client.invalidateQueries({ queryKey: ["customers"] });
        setFailed(t("customers.edit.refused"));
        return;
      case "phone_taken":
        refuse({ phone: t("customers.edit.phoneTaken") });
        return;
      case "failed":
        unsure.current = new Set([...unsure.current, ...outcome.unsure]);
        setFailed(t(outcome.isOffline ? "customers.edit.offline" : "customers.edit.failed"));
    }
  }

  async function save() {
    if (sending.current) return;
    const ask = customerEditAsk(customer, form, unsure.current);
    if (ask.kind === "none") return onDone();
    setFailed(null);
    setProblems({});
    if (ask.kind === "problems") return refuse(problemTexts(ask.problems));
    sending.current = true;
    setIsSending(true);
    try {
      await send(ask.body);
    } finally {
      sending.current = false;
      setIsSending(false);
    }
  }

  return {
    root,
    businessId: customer.businessId,
    /** The addresses as saved: nothing is suggested for them. */
    saved: customer,
    form,
    problems,
    failed,
    isSending,
    change: (parts: Partial<CustomerEditForm>, path: CustomerEditPath) => {
      setForm((now) => ({ ...now, ...parts }));
      setProblems(({ [path]: _fixed, ...others }) => others);
    },
    /** A property came or went: the others moved, so their problems wait for the next save. */
    setProperties: (properties: PropertyForm[], focus: CustomerEditPath | null) => {
      setForm((now) => ({ ...now, properties }));
      setProblems((now) =>
        Object.fromEntries(Object.entries(now).filter(([path]) => !path.startsWith("properties"))),
      );
      if (focus) focusOn(focus);
    },
    save: () => void save(),
    /** Not while a save is on its way: its answer would have no one to tell. */
    leave: (then: () => void) => {
      if (!sending.current) then();
    },
  };
}

export type EditCustomerView = ReturnType<typeof useEditCustomer>;
