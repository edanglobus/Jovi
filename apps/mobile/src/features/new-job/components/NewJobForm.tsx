// New job (design/v4/new-job-any-order/phone.png): what the caller says, in any order, in a sheet with the main
// button under it. It knows no route, no list of businesses and no role: `form` says what to show.
// Spec: agent-os/specs/2026-12-27-1120-new-job-any-order. Logic: ../hooks/use-new-job.ts
import { firstNameOf, type MissingPart } from "@jovi/shared";
import { NewGroups, SheetPage, space } from "@jovi/ui";
import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from "react";
import { Keyboard, type ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { draftWords } from "../draft-saver";
import type { NewJobForm as Form } from "../hooks/use-new-job";
import { openJobText } from "../open-job";
import { techRows, whoCard } from "../who";
import { BusyDialog } from "./BusyDialog";
import { CustomerRows, type FieldRef } from "./CustomerRows";
import { JobTypeRow } from "./JobTypeRow";
import { JobTypesSheet } from "./JobTypesSheet";
import { LatestCustomers } from "./LatestCustomers";
import { LeaveDialog } from "./LeaveDialog";
import { MorePart } from "./MorePart";
import { NewJobFooter } from "./NewJobFooter";
import { NewLookParts } from "./NewLookParts";
import { OpenJobWarning } from "./OpenJobWarning";
import { PriceAndNote } from "./PriceAndNote";
import { TechsSheet } from "./TechsSheet";
import { WhenRow } from "./WhenRow";
import { WhoCard } from "./WhoCard";
import { useWhoPart } from "./WhoIsIt";

function HasOpenJob({ form }: { form: Pick<Form, "openJob" | "customer" | "nextJobAt" | "zone"> }) {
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

function usePlaces() {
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

export function NewJobForm({
  form,
  businessRow,
  onClose,
}: {
  form: Form;
  /** Which business the job is for (B80); null for one business. */
  businessRow: ReactNode;
  onClose: () => void;
}) {
  const { bottom } = useSafeAreaInsets();
  const { draft, who, jobTypes } = form;
  const [sheet, setSheet] = useState<"types" | "techs" | "leave" | null>(null);
  const closeSheet = () => setSheet(null);
  const { scroll, goTo, mark } = usePlaces();
  const phone = useRef<FieldRef>(null);
  const address = useRef<FieldRef>(null);
  const types = jobTypes.data ?? [];
  const isNewLook = useIsNewLook();
  const whoPart = useWhoPart(form);
  const isFinding = isNewLook && whoPart.isFinding;

  const hasOpenJob = form.openJob;
  useEffect(() => {
    // The warning stands under the customer, and the pressed button is far below it.
    if (hasOpenJob) scroll.current?.scrollTo({ y: 0, animated: true });
  }, [hasOpenJob, scroll]);

  const goOn = (part: MissingPart) => {
    switch (part) {
      case "phone":
        return phone.current?.focus();
      case "address":
        return address.current?.focus();
      case "jobType":
        return types.length > 0 ? setSheet("types") : goTo("jobType");
      case "questions":
        goTo("jobType");
        return form.showProblems();
      case "time":
        return form.showProblems();
      case "who":
        return isNewLook ? setSheet("techs") : goTo("who");
    }
  };
  // The job is made, or nothing is typed: there is nothing to ask.
  const close = () => (form.isBlank || form.assign || form.offers ? onClose() : setSheet("leave"));
  const finishLater = async () => {
    closeSheet();
    if (await form.finishLater()) onClose();
  };
  const throwAway = async () => {
    closeSheet();
    await form.discard();
    onClose();
  };
  return (
    <NewGroups isOn={isNewLook}>
      <SheetPage
        title={t("newJob.title")}
        // An empty form has no draft to keep.
        titleEnd={form.isBlank || isNewLook ? undefined : draftWords(form.saveFailed).titleEnd}
        // Also once the rest shows, so the fields stay where they are.
        {...(isNewLook && whoPart.part === "fields" && { subtitle: t("newJob.find.label") })}
        action={{
          label: t(isNewLook ? "newJob.cancel" : "newJob.close"),
          onPress: close,
          disabled: form.sending,
        }}
        footer={
          // Nothing to go on with before it is said who it is for; the job may be made already.
          isFinding && !form.assign && !form.offers ? undefined : (
            <NewJobFooter
              form={form}
              isNewLook={isNewLook}
              onNext={goOn}
              onFinishLater={() => void finishLater()}
              onClose={onClose}
            />
          )
        }
        ground="page"
        scrollRef={scroll}
        bottomInset={bottom}
      >
        {draft && who && isNewLook ? (
          <Lockable isLocked={form.sending}>
            {businessRow}
            <NewLookParts
              form={form}
              draft={draft}
              view={who}
              who={whoPart}
              fields={{ phone, address }}
              mark={mark}
              warning={<HasOpenJob form={form} />}
              onAllTypes={() => setSheet("types")}
              onWho={() => setSheet("techs")}
            />
          </Lockable>
        ) : null}
        {draft && who && !isNewLook ? (
          <>
            {businessRow}
            <LatestCustomers form={form} />
            <CustomerRows form={form} draft={draft} finder={form} fields={{ phone, address }} />
            <HasOpenJob form={form} />
            <View {...mark("jobType")} style={PARTS}>
              <JobTypeRow form={form} draft={draft} onMore={() => setSheet("types")} />
            </View>
            <WhenRow form={form} draft={draft} />
            <View {...mark("who")}>
              <WhoCard form={form} view={who} onAllTechs={() => setSheet("techs")} />
            </View>
            <PriceAndNote form={form} draft={draft} />
            <MorePart form={form} draft={draft} savedRate={form.savedRate} />
          </>
        ) : null}
      </SheetPage>
      <JobTypesSheet
        open={sheet === "types"}
        types={types}
        picked={draft?.jobTypeId ?? null}
        onPick={form.pickJobType}
        onClose={closeSheet}
      />
      <TechsSheet
        open={sheet === "techs"}
        rows={who ? techRows(who) : []}
        {...(isNewLook &&
          who && { choices: whoCard(who, form.techsLoading), onChoose: form.choose })}
        onTap={form.tapTech}
        onClose={closeSheet}
      />
      <LeaveDialog
        visible={sheet === "leave"}
        onFinishLater={() => void finishLater()}
        onThrowAway={() => void throwAway()}
        onStay={closeSheet}
      />
      <BusyDialog form={form} />
    </NewGroups>
  );
}

/** What is sent can't change on its way; if it fails, all of it is still here. */
function Lockable({ isLocked, children }: { isLocked: boolean; children: ReactNode }) {
  useEffect(() => {
    if (isLocked) Keyboard.dismiss();
  }, [isLocked]);
  return <View style={isLocked ? LOCKED : PARTS}>{children}</View>;
}

/** The gap between the parts of a SheetPage. */
const PARTS = { gap: space.lg } as const;
const LOCKED = { ...PARTS, opacity: 0.5, pointerEvents: "none" } as const;
