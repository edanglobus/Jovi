// New job in the new look (B1033, B1035, design/v4/servlex-look/new-job-and-who-goes): the job on one page, then who
// goes on a page of its own, then the page that waits for the first yes. Nothing moves while it is filled in, and
// what is typed is kept as it is typed. Logic: ../hooks/use-new-job.ts
// Spec: agent-os/specs/2027-01-02-0945-new-job-and-who-goes
import type { MissingPart } from "@jovi/shared";
import { NewGroups, SheetPage } from "@jovi/ui";
import { useEffect, useRef, useState } from "react";
import { Keyboard, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { atWhoGoes } from "../who";
import { AskedPage } from "./AskedPage";
import { BusyDialog } from "./BusyDialog";
import type { FieldRef } from "./CustomerRows";
import { HasOpenJob, Lockable, PARTS, useLeave, usePlaces, useTopOnOpenJob } from "./FormFrame";
import { JobPart } from "./JobPart";
import { NewJobPageFooter } from "./NewJobFooter";
import type { NewJobFormProps } from "./NewJobForm";
import { RestPart } from "./RestPart";
import { WhenPart } from "./WhenPart";
import { WhoIsIt } from "./WhoIsIt";
import { WhoPage } from "./WhoPage";

export function NewJobPage({ form, businessRow, onClose }: NewJobFormProps) {
  const [isWho, setWho] = useState(false);
  const { who, asked } = form;
  const hasProblem = Object.keys(form.errors).length > 0;
  // The fields are on New job: who goes has nothing to put right.
  useEffect(() => {
    if (hasProblem) setWho(false);
  }, [hasProblem]);
  const toWho = () => {
    Keyboard.dismiss();
    if (!form.isReady()) return;
    form.edit(atWhoGoes);
    setWho(true);
  };
  const page =
    who && asked ? (
      <AskedPage form={form} view={who} asked={asked} />
    ) : who && isWho ? (
      <WhoPage
        form={form}
        view={who}
        warning={form.openJob ? <HasOpenJob form={form} /> : null}
        onBack={() => setWho(false)}
        onClose={onClose}
      />
    ) : (
      <JobPage {...{ form, businessRow, onClose }} onWho={toWho} />
    );
  return (
    <NewGroups>
      {page}
      <BusyDialog form={form} />
    </NewGroups>
  );
}

function JobPage({ form, businessRow, onClose, onWho }: NewJobFormProps & { onWho: () => void }) {
  const { bottom } = useSafeAreaInsets();
  const { draft, who } = form;
  const { scroll, goTo, mark } = usePlaces();
  const phone = useRef<FieldRef>(null);
  const address = useRef<FieldRef>(null);
  const leave = useLeave(form, onClose);
  useTopOnOpenJob(form, scroll);

  const goOn = (part: MissingPart) => {
    switch (part) {
      case "phone":
        return phone.current?.focus();
      case "address":
        return address.current?.focus();
      case "jobType":
        return goTo("jobType");
      case "who":
        return onWho();
      default:
        if (part === "questions") goTo("jobType");
        return form.showProblems();
    }
  };
  return (
    <>
      <SheetPage
        title={t("newJob.title")}
        action={{ label: t("newJob.cancel"), onPress: leave.close, disabled: form.sending }}
        footer={<NewJobPageFooter form={form} onNext={goOn} onWho={onWho} onClose={onClose} />}
        ground="page"
        scrollRef={scroll}
        bottomInset={bottom}
      >
        {draft && who ? (
          <Lockable isLocked={form.sending}>
            {businessRow}
            <WhoIsIt form={form} draft={draft} fields={{ phone, address }} />
            <HasOpenJob form={form} />
            <View {...mark("jobType")} style={PARTS}>
              <JobPart form={form} draft={draft} />
            </View>
            <WhenPart form={form} draft={draft} />
            <RestPart form={form} draft={draft} shown={form.shown ?? draft} />
          </Lockable>
        ) : null}
      </SheetPage>
      {leave.dialog}
    </>
  );
}
