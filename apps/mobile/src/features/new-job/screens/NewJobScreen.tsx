// New job: which business it is for, and the form, ../components/NewJobPage.tsx, or NewJobForm.tsx in the look
// before Servlex.
// Business row and sheet (B80): design/mobile/new-new-job-extras-sign-out-and-notices N.1 and N.2; logic
// in ../hooks/use-business-choice.ts.
import { themed } from "@jovi/ui";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { type CustomerParams, customerFromParams, type SlotParams } from "../assign";
import { BusinessPickerSheet } from "../components/BusinessPickerSheet";
import { BusinessRow } from "../components/BusinessRow";
import { NewJobForm } from "../components/NewJobForm";
import { NewJobPage } from "../components/NewJobPage";
import { closeSheet } from "../hooks/close-sheet";
import { useBusinessChoice } from "../hooks/use-business-choice";
import { useNewJob } from "../hooks/use-new-job";
import type { LastBusinessStore } from "../last-business-store";

/** Route params from a calendar slot; all empty from the tab bar's "+". */
type SlotRoute = Partial<Record<keyof SlotParams, string>>;
/** Route params from a customer card (B84). */
type CustomerRoute = Partial<Record<keyof CustomerParams, string>>;

/** A slot or customer card names its business (ADR 0010), when the person may create jobs there. */
function openedFrom(
  slot: SlotRoute | undefined,
  customer: CustomerRoute | undefined,
  businesses: Record<string, readonly string[]>,
) {
  const slotBusiness =
    slot?.businessId && businesses[slot.businessId]?.includes("job.create")
      ? slot.businessId
      : null;
  return { slotBusiness, fromCustomer: customer && customerFromParams(customer, businesses) };
}

/** The slot's time and, with job.assign, its tech. */
function slotParams(
  slot: SlotRoute | undefined,
  slotBusiness: string | null,
  canAssign: boolean,
): SlotParams | undefined {
  if (!slotBusiness || !slot?.scheduledAt) return undefined;
  return {
    businessId: slotBusiness,
    scheduledAt: slot.scheduledAt,
    techId: canAssign ? slot.techId : undefined,
    techName: canAssign ? slot.techName : undefined,
  };
}

export function NewJobScreen({
  slot,
  customer,
  resume,
}: {
  slot?: SlotRoute;
  customer?: CustomerRoute;
  /** A job not finished, from Today (B858). */
  resume?: string | undefined;
}) {
  const styles = useStyles();
  const signedIn = useSignedIn();
  const businesses = signedIn?.businesses ?? {};
  const { slotBusiness, fromCustomer } = openedFrom(slot, customer, businesses);
  const choice = useBusinessChoice({
    userId: signedIn?.userId ?? "",
    businesses,
    fixed: slotBusiness ?? fromCustomer?.businessId ?? null,
  });
  const businessId = choice.businessId;
  // No business that allows it: nothing to show (the "+" is hidden too).
  if (!signedIn || !businessId) return <View style={styles.screen} />;
  const actions = businesses[businessId] ?? [];
  const canAssign = actions.includes("job.assign");
  const fromSlot = slotParams(slot, slotBusiness, canAssign);
  return (
    <>
      {/* Keyed by person and business: a switch starts a fresh form with that pair's own draft. */}
      <NewJobSheet
        key={`${signedIn.userId}.${businessId}`}
        businessId={businessId}
        userId={signedIn.userId}
        canSeeCustomers={actions.includes("customer.view")}
        canAssign={canAssign}
        canAccept={actions.includes("job.accept")}
        canList={actions.includes("job.view_all")}
        slot={fromSlot}
        fromCustomer={fromCustomer?.businessId === businessId ? fromCustomer : undefined}
        resume={resume}
        lastBusiness={choice.store}
        businessRow={choice.row ? <BusinessRow row={choice.row} onPress={choice.tap} /> : null}
      />
      <BusinessPickerSheet
        open={choice.sheetOpen}
        sheet={choice.sheet}
        onPick={choice.pick}
        onClose={choice.closeSheet}
      />
    </>
  );
}

function NewJobSheet(props: {
  businessId: string;
  userId: string;
  canSeeCustomers: boolean;
  canAssign: boolean;
  canAccept: boolean;
  canList: boolean;
  slot: SlotParams | undefined;
  fromCustomer: CustomerParams | undefined;
  resume: string | undefined;
  lastBusiness: LastBusinessStore;
  /** The Business row (B80), first in the form; null for one business. */
  businessRow: ReactNode;
}) {
  const { businessRow, ...options } = props;
  const isNewLook = useIsNewLook();
  const form = useNewJob({ ...options, isNewLook, onCreated: closeSheet });
  const Form = isNewLook ? NewJobPage : NewJobForm;
  return <Form form={form} businessRow={businessRow} onClose={closeSheet} />;
}

const useStyles = themed((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg.page },
}));
