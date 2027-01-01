// The customer's email, typed where an estimate or an invoice goes to (B959, picture 40) and saved on the customer.
import { customerEmailSchema, editCustomer, valueOrThrow } from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { getApi } from "../../api";
import { t } from "../../i18n";
import { customerEmailQuery } from "./customer-email";

export function useEmailField({
  businessId,
  customerId,
  isMissing,
  canEdit,
}: {
  businessId: string;
  /** null: not theirs to see. */
  customerId: string | null;
  isMissing: boolean;
  canEdit: boolean;
}) {
  const client = useQueryClient();
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [isSaved, setSaved] = useState(false);
  const saving = useRef<Promise<boolean> | null>(null);
  const needs = isMissing && !isSaved;

  async function write(customer: string, email: string): Promise<boolean> {
    try {
      const answer = valueOrThrow(
        await getApi().call(editCustomer, {
          params: { customerId: customer },
          body: { businessId, email },
        }),
      );
      client.setQueryData(customerEmailQuery(businessId, customer).queryKey, answer.customer.email);
      void client.invalidateQueries({ queryKey: ["customers"] });
      setSaved(true);
      return true;
    } catch {
      setProblem(t("priced.emailNotSaved"));
      return false;
    }
  }

  return {
    /** The page needs an email before it can send. */
    needs,
    isOpen: needs && canEdit && customerId !== null,
    typed,
    problem,
    onType: (text: string) => {
      setTyped(text);
      setProblem(null);
    },
    /** True once there is an email to send to. */
    save: async (): Promise<boolean> => {
      if (!needs) return true;
      if (customerId === null) return false;
      const read = customerEmailSchema.safeParse(typed);
      if (!read.success) {
        setProblem(t("customers.edit.emailInvalid"));
        return false;
      }
      // Leaving the field and pressing Send ask at once.
      saving.current ??= write(customerId, read.data).finally(() => {
        saving.current = null;
      });
      return saving.current;
    },
  };
}
export type EmailField = ReturnType<typeof useEmailField>;
