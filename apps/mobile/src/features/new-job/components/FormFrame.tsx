// What both looks of New job's form share, until B920: the open job's warning, the page that moves to a part, and
// the question after Cancel.
import { firstNameOf } from "@jovi/shared";
import { space } from "@jovi/ui";
import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from "react";
import { Keyboard, type ScrollView, View } from "react-native";
import { t } from "../../../i18n";
import type { NewJobForm as Form } from "../hooks/use-new-job";
import { openJobText } from "../open-job";
import { LeaveDialog } from "./LeaveDialog";
import { OpenJobWarning } from "./OpenJobWarning";

export function HasOpenJob({
  form,
}: {
  form: Pick<Form, "openJob" | "customer" | "nextJobAt" | "zone">;
}) {
  const someone = t("newJob.openJob.someone");
  const name = form.customer?.name ?? someone;
  const { nextJobAt, zone } = form;
  if (!form.openJob) {
    return nextJobAt && zone.timeZone ? (
      <OpenJobWarning
        title={openJobText(
          firstNameOf(form.customer?.name) || someone,
          nextJobAt,
          new Date(),
          zone.timeZone,
        )}
      />
    ) : null;
  }
  return (
    <OpenJobWarning title={t("newJob.openJob.title", { name })} body={t("newJob.openJob.body")} />
  );
}

/** The parts the main button goes to by moving the page. */
type Place = "jobType" | "who";

export function usePlaces() {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const tops = useRef<Partial<Record<Place, number>>>({});
  return {
    scroll,
    goTo: (place: Place) =>
      scroll.current?.scrollTo({ y: tops.current[place] ?? 0, animated: true }),
    /** For the View around that part. */
    mark: (place: Place) => ({
      onLayout: ({ nativeEvent }: { nativeEvent: { layout: { y: number } } }) => {
        tops.current[place] = nativeEvent.layout.y;
      },
    }),
  };
}

/** Cancel with something typed asks first; `dialog` is the question. */
export function useLeave(form: Form, onClose: () => void) {
  const [isAsking, setAsking] = useState(false);
  const stay = () => setAsking(false);
  const finishLater = async () => {
    stay();
    if (await form.finishLater()) onClose();
  };
  const throwAway = async () => {
    stay();
    await form.discard();
    onClose();
  };
  return {
    // The job is made, or nothing is typed: there is nothing to ask.
    close: () => (form.isBlank || form.assign || form.offers ? onClose() : setAsking(true)),
    finishLater: () => void finishLater(),
    dialog: (
      <LeaveDialog
        visible={isAsking}
        onFinishLater={() => void finishLater()}
        onThrowAway={() => void throwAway()}
        onStay={stay}
      />
    ),
  };
}

/** The warning stands under the customer, and the pressed button is far below it. */
export function useTopOnOpenJob(
  { openJob }: Pick<Form, "openJob">,
  scroll: ReturnType<typeof usePlaces>["scroll"],
) {
  useEffect(() => {
    if (openJob) scroll.current?.scrollTo({ y: 0, animated: true });
  }, [openJob, scroll]);
}

/** What is sent can't change on its way; if it fails, all of it is still here. */
export function Lockable({ isLocked, children }: { isLocked: boolean; children: ReactNode }) {
  useEffect(() => {
    if (isLocked) Keyboard.dismiss();
  }, [isLocked]);
  return <View style={isLocked ? LOCKED : PARTS}>{children}</View>;
}

/** The gap between the parts of a SheetPage. */
export const PARTS = { gap: space.lg } as const;
const LOCKED = { ...PARTS, opacity: 0.5, pointerEvents: "none" } as const;
