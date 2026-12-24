// The fields of setup step 4 (B472): techs or alone, and the default tech share.
import { shareOf } from "@jovi/shared";
import { ChoiceTiles } from "@jovi/ui/web";
import { useId } from "react";
import { t } from "../../../i18n";
import { ShareField, ShareStep } from "../../ui";
import type { SetupTechsState } from "../hooks/use-setup-techs";

const CHOICES = [
  { value: "techs", label: t("setUpTechs.have"), line: t("setUpTechs.haveLine") },
  { value: "alone", label: t("setUpTechs.alone"), line: t("setUpTechs.aloneLine") },
] as const;

/** The shares most owners give, one press away. */
const USUAL = [30, 35, 40, 50];

function Share({ state }: { state: SetupTechsState }) {
  const { typed, saved, busy, type } = state;
  const errorId = useId();
  const step = { value: typed, saved, disabled: busy, onChange: type };
  return (
    <div className="setup-field">
      {/* The field has the same name for screen readers. */}
      <span aria-hidden="true" className="setup-label">
        {t("settings.share.title")}
      </span>
      <div className="setup-share">
        <div>
          <ShareField
            label={t("settings.share.title")}
            value={typed}
            readOnly={busy}
            onChange={type}
            errorId={state.isWrong ? errorId : undefined}
          />
          <p>{t("settings.share.ofEachJob")}</p>
        </div>
        <ShareStep way="lower" {...step} />
        <ShareStep way="raise" {...step} />
      </div>
      {state.isWrong ? (
        <p id={errorId} role="alert" className="setup-line" data-wrong="">
          {t("settings.share.wrong")}
        </p>
      ) : null}
      <div className="setup-usual">
        {USUAL.map((percent) => (
          <button
            key={percent}
            type="button"
            aria-pressed={shareOf(typed) === percent}
            disabled={busy}
            onClick={() => type(String(percent))}
          >
            {t("ui.percent.value", { percent })}
          </button>
        ))}
      </div>
    </div>
  );
}

export function TechsForm({ state }: { state: SetupTechsState }) {
  return (
    <>
      <ChoiceTiles
        label={t("setUpTechs.title")}
        choices={CHOICES}
        picked={state.isAlone ? "alone" : "techs"}
        onPick={(picked) => state.pickAlone(picked === "alone")}
      />
      {state.isAlone ? null : <Share state={state} />}
    </>
  );
}
