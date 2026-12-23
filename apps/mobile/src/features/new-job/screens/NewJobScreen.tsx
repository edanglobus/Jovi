// New job: which business it is for, and the form, or the Pick techs step once the job is made. The
// form (design/v4/ux-review/phone-new-job.png) is ../components/NewJobForm.tsx.
// Business row and sheet (B80): design/mobile/new-new-job-extras-sign-out-and-notices N.1 and N.2; logic
// in ../hooks/use-business-choice.ts. Pick techs (B79): owner-companion-new-job, Pick technicians.
import { colors } from "@jovi/ui";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSignedIn } from "../../auth";
import { type CustomerParams, customerFromParams, type SlotParams } from "../assign";
import { BusinessPickerSheet } from "../components/BusinessPickerSheet";
import { BusinessRow } from "../components/BusinessRow";
import { NewJobForm } from "../components/NewJobForm";
import { PickTechs } from "../components/PickTechs";
import { useBusinessChoice } from "../hooks/use-business-choice";
import { useNewJob } from "../hooks/use-new-job";
import type { LastBusinessStore } from "../last-business-store";
import { pickStepView } from "../pick-techs";

const close = () => (router.canGoBack() ? router.back() : router.replace("/today"));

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

export function NewJobScreen({ slot, customer }: { slot?: SlotRoute; customer?: CustomerRoute }) {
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
  lastBusiness: LastBusinessStore;
  /** The Business row (B80), first in the form; null for one business. */
  businessRow: ReactNode;
}) {
  const { businessRow, ...options } = props;
  const form = useNewJob({ ...options, onCreated: close });
  if (form.pick) {
    return (
      <SafeAreaView edges={["top", "bottom"]} style={styles.screen}>
        <PickTechs
          view={pickStepView(form.pickLoad, props.userId, form.draft?.when !== "now")}
          ticked={form.pick.ticked}
          message={form.pick.message}
          sending={form.sending}
          onTick={form.tick}
          onSend={form.sendPicked}
          onReload={form.reloadTechs}
          onClose={form.closePick}
        />
      </SafeAreaView>
    );
  }
  return <NewJobForm form={form} businessRow={businessRow} onClose={close} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
});
