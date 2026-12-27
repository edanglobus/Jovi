// One job type in the side panel (B475, design v4/onboarding/web-settings-job-type-open), or a new one.
import type { JobTypeLineCode } from "@jovi/shared";
import { Button, Dialog, Drawer, DrawerNote, Input, TextLink } from "@jovi/ui/web";
import { type ReactNode, useId } from "react";
import { t } from "../../../i18n";
import { FAILURE_WORDS, lineText } from "../../ui";
import type { JobTypePanelState } from "../hooks/use-job-type-panel";
import type { JobTypesReads } from "../hooks/use-job-types";
import { JobTypeQuestions } from "./JobTypeQuestions";

type Panel = NonNullable<JobTypePanelState["panel"]>;
type PartProps = { state: JobTypePanelState; panel: Panel };

const words = (line: JobTypeLineCode | undefined) => line && lineText(line);

function Line({ id, error, hint }: { id: string; error?: string | undefined; hint: string }) {
  return (
    <p
      id={id}
      role={error ? "alert" : undefined}
      className="job-type-line"
      data-wrong={error && ""}
    >
      {error ?? hint}
    </p>
  );
}

/** One line under both boxes: a wrong range is about the pair. */
function PriceFields({ state, panel, id }: PartProps & { id: string }) {
  const lineId = `${id}-line`;
  const error = words(state.lines.price);
  const box = (key: "min" | "max") => (
    <Input
      id={`${id}-${key}`}
      size="lg"
      hideLabel
      label={t(`settings.jobTypes.${key}`)}
      className="job-type-box"
      inputMode="decimal"
      autoComplete="off"
      value={panel.typed[key]}
      readOnly={state.busy}
      onChange={({ target }) => state.change({ [key]: target.value })}
      aria-invalid={error ? true : undefined}
      aria-describedby={lineId}
    />
  );
  return (
    <fieldset className="job-type-part">
      <legend>{t("settings.jobTypes.price")}</legend>
      <div className="job-type-prices">
        {box("min")}
        <span>{t("settings.jobTypes.to")}</span>
        {box("max")}
      </div>
      <Line id={lineId} error={error} hint={t("settings.jobTypes.priceHint")} />
    </fieldset>
  );
}

function Choice({
  name,
  title,
  line,
  isPicked,
  disabled,
  onPick,
}: {
  name: string;
  title: string;
  line: string;
  isPicked: boolean;
  disabled: boolean;
  onPick: () => void;
}) {
  return (
    <label className="job-type-choice">
      <input type="radio" name={name} checked={isPicked} disabled={disabled} onChange={onPick} />
      <strong>{title}</strong> <span>{line}</span>
    </label>
  );
}

function ShareChoices({ state, panel, reads }: PartProps & { reads: JobTypesReads }) {
  const id = useId();
  const { isOwnShare, percent } = panel.typed;
  const error = words(state.lines.percent);
  const { defaultPercent } = reads;
  return (
    <>
      <div className="job-type-choices">
        <Choice
          name={id}
          title={t("settings.jobTypes.default")}
          line={
            defaultPercent === undefined
              ? t("settings.jobTypes.defaultUnknown")
              : t("settings.jobTypes.defaultNow", { percent: defaultPercent })
          }
          isPicked={!isOwnShare}
          disabled={state.busy}
          onPick={() => state.change({ isOwnShare: false })}
        />
        <Choice
          name={id}
          title={t("settings.jobTypes.own")}
          line={t("settings.jobTypes.ownOnly")}
          isPicked={isOwnShare}
          disabled={state.busy}
          onPick={state.pickOwnShare}
        />
      </div>
      {isOwnShare ? (
        <Input
          size="lg"
          hideLabel
          label={t("settings.jobTypes.ownPercent")}
          className="job-type-box"
          inputMode="numeric"
          autoComplete="off"
          value={percent}
          readOnly={state.busy}
          onChange={({ target }) => state.change({ percent: target.value })}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-wrong ${id}-counts` : `${id}-counts`}
        />
      ) : null}
      {error ? <Line id={`${id}-wrong`} error={error} hint="" /> : null}
      <Line
        id={`${id}-counts`}
        hint={t(isOwnShare ? "settings.jobTypes.ownCounts" : "settings.jobTypes.defaultCounts")}
      />
    </>
  );
}

function SharePart({ state, panel, reads }: PartProps & { reads: JobTypesReads }) {
  const { jobType, percent } = panel.saved;
  let part: ReactNode;
  if (percent !== undefined) part = <ShareChoices state={state} panel={panel} reads={reads} />;
  else if (jobType && reads.shareOf(jobType).kind === "failed") {
    part = (
      <DrawerNote
        role="alert"
        action={<TextLink onClick={reads.retryShares}>{t("ui.error.retry")}</TextLink>}
      >
        {t("settings.jobTypes.shareReadFailed")}
      </DrawerNote>
    );
  } else part = <DrawerNote role="status">{t("settings.jobTypes.shareLoading")}</DrawerNote>;
  return (
    <fieldset className="job-type-part">
      <legend>{t("settings.jobTypes.share")}</legend>
      {part}
    </fieldset>
  );
}

function StopOffering({ state, panel }: PartProps) {
  const { jobType } = panel.saved;
  const { stopCheck, busy } = state;
  if (!jobType) return null;
  return (
    <div className="job-type-stop">
      <TextLink className="job-type-stop-link" disabled={busy} onClick={state.askStop}>
        {t("settings.jobTypes.stop")}
      </TextLink>
      <p className="job-type-line">{t("settings.jobTypes.stopNote")}</p>
      <Dialog
        role="alertdialog"
        title={t("settings.jobTypes.stopTitle", { name: jobType.name })}
        description={t("settings.jobTypes.stopBody")}
        open={stopCheck !== null}
        onOpenChange={(open) => {
          if (!open) state.keep();
        }}
        footer={
          <>
            <Button variant="secondary" disabled={busy} onClick={state.keep}>
              {t("settings.jobTypes.keep")}
            </Button>
            <Button variant="destructive" loading={busy} onClick={() => void state.stop()}>
              {t("settings.jobTypes.stopConfirm")}
            </Button>
          </>
        }
      >
        <p className="job-type-again">
          {t("settings.jobTypes.stopAgain")}
          {jobType.fields.length > 0 ? ` ${t("settings.jobTypes.stopFields")}` : null}
        </p>
        {stopCheck?.failure ? (
          <p role="alert" className="job-type-line" data-wrong="">
            {t(FAILURE_WORDS[stopCheck.failure])}
          </p>
        ) : null}
      </Dialog>
    </div>
  );
}

export function JobTypePanel({
  state,
  reads,
  seesShare,
  addButtonId,
}: {
  state: JobTypePanelState;
  reads: JobTypesReads;
  seesShare: boolean;
  addButtonId: string;
}) {
  const formId = useId();
  const { panel, busy } = state;
  if (!panel) return null;
  return (
    <Drawer
      open={state.isOpen}
      onOpenChange={(open) => {
        if (!open) state.close();
      }}
      // The title changes when a save goes half way; the fields must stay.
      subject={panel.id}
      startAt={() => (panel.startsAtPrice ? document.getElementById(`${formId}-price-min`) : null)}
      returnTo={() => (panel.isStopped ? document.getElementById(addButtonId) : null)}
      title={panel.saved.jobType?.name ?? t("settings.jobTypes.add")}
      closeLabel={t("settings.jobTypes.close")}
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={state.close}>
            {t("settings.cancel")}
          </Button>
          <Button
            type="submit"
            form={formId}
            loading={busy && state.stopCheck === null}
            loadingLabel={t("working.saving")}
            disabled={panel.isOver || busy}
          >
            {t("settings.save")}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        className="job-type-form"
        onSubmit={(event) => {
          event.preventDefault();
          void state.save();
        }}
      >
        <Input
          size="lg"
          label={t("settings.jobTypes.nameLabel")}
          autoComplete="off"
          value={panel.typed.name}
          readOnly={busy}
          onChange={({ target }) => state.change({ name: target.value })}
          error={words(state.lines.name)}
        />
        <PriceFields state={state} panel={panel} id={`${formId}-price`} />
        <JobTypeQuestions
          key={panel.id}
          questions={panel.typed.questions ?? []}
          lines={state.lines.questions ?? {}}
          busy={busy}
          onChange={(questions) => state.change({ questions })}
        />
        {seesShare ? <SharePart state={state} panel={panel} reads={reads} /> : null}
        {panel.failure ? (
          <p role="alert" className="job-type-line" data-wrong="">
            {t(FAILURE_WORDS[panel.failure])}
          </p>
        ) : null}
      </form>
      <StopOffering state={state} panel={panel} />
    </Drawer>
  );
}
