// Mark paid from the jobs to settle (B670): the open sheet, how the customer paid and the send. One
// key per sheet and way, so Confirm again after a lost answer never pays twice.
import { actionKeys, codeOf, type PaymentMethod, payInvoice, valueOrThrow } from "@jovi/shared";
import { haptic } from "@jovi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useRef, useState } from "react";
import { t } from "../../../i18n";
import { api } from "../../auth";
import { jobsToSettleKey } from "../jobs-to-settle";
import { type InvoiceToPay, payFailure, payRefusal } from "../mark-paid";

type Sheet = { invoice: InvoiceToPay; press: string };

export function useMarkPaid(businessId: string) {
  const queryClient = useQueryClient();
  const [keys] = useState(() => actionKeys(randomUUID));
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [way, setWay] = useState<PaymentMethod | null>(null);
  const [sending, setSending] = useState(false);
  // A second press before the next draw must not send twice.
  const running = useRef(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [note, setNote] = useState<{ text: string; isError: boolean } | null>(null);

  const readAgain = () => queryClient.invalidateQueries({ queryKey: jobsToSettleKey(businessId) });

  const send = async (asked: Sheet, paymentMethod: PaymentMethod) => {
    const { id, number } = asked.invoice;
    try {
      await keys.withKey(["pay", asked.press, paymentMethod], async (idempotencyKey) =>
        valueOrThrow(
          await api.call(payInvoice, {
            params: { invoiceId: id },
            body: { businessId, paymentMethod },
            idempotencyKey,
          }),
        ),
      );
      haptic("success");
      setNote({ text: t("money.markPaid.done", { number }), isError: false });
    } catch (error) {
      const code = codeOf(error);
      const refusal = payRefusal(code);
      if (refusal === null) {
        setProblem(payFailure(code));
        // It may be paid, and Confirm is off until the list is read again. No one waits for it.
        void readAgain();
        return;
      }
      setNote({ text: refusal, isError: true });
    }
    setSheet(null);
    await readAgain();
  };

  return {
    sheet: sheet && { invoice: sheet.invoice, way, sending, problem },
    note,
    open: (invoice: InvoiceToPay) => {
      setSheet({ invoice, press: randomUUID() });
      setWay(null);
      setProblem(null);
      setNote(null);
    },
    onWay: setWay,
    cancel: () => {
      // An answer on its way decides what shows.
      if (running.current) return;
      setSheet(null);
      // The read after the failure may have failed too.
      if (problem !== null) void readAgain();
    },
    confirm: async () => {
      if (sheet === null || way === null || running.current) return;
      running.current = true;
      setSending(true);
      setProblem(null);
      try {
        await send(sheet, way);
      } finally {
        running.current = false;
        setSending(false);
      }
    },
  };
}

export type MarkPaid = ReturnType<typeof useMarkPaid>;
