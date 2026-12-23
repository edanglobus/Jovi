// The page every setup step shares (B322, design v4/onboarding/web-setup-*): the form's side, its
// buttons, and the picture beside it.
import {
  Button,
  FormNote,
  PreviewPanel,
  StepPage,
  type StepPageBars,
  TextLink,
} from "@jovi/ui/web";
import { type ReactNode, useId } from "react";
import { type TextKey, t } from "../../../i18n";
import { AppLogo } from "../../brand";
import { SETUP_STEP_COUNT } from "../setup-steps";
import "../setup.css";

/** The bars and "Step 2 of 5"; none after the last step. */
function barsOf(step: number | undefined): StepPageBars {
  if (step === undefined) return {};
  const count = SETUP_STEP_COUNT;
  return { step, stepCount: count, stepLabel: t("setUp.step", { step, count }) };
}

export function SetupPage({
  step,
  title,
  subtitle,
  previewTitle,
  preview,
  error,
  busy = false,
  isOff = false,
  mainLabel = t("setUp.continue"),
  onContinue,
  other,
  onBack,
  onFinishLater,
  children,
}: {
  /** Left out after the last step. */
  step?: number;
  title: string;
  subtitle: ReactNode;
  previewTitle: string;
  preview: ReactNode;
  /** A line of no single field. */
  error?: TextKey | null;
  busy?: boolean;
  /** Nothing to continue with yet. */
  isOff?: boolean;
  mainLabel?: string;
  onContinue: () => void;
  /** Another way on, before the main button. */
  other?: { label: string; onPress: () => void } | undefined;
  onBack?: (() => void) | undefined;
  onFinishLater?: (() => void) | undefined;
  children: ReactNode;
}) {
  const formId = useId();
  return (
    <StepPage
      logo={<AppLogo />}
      {...barsOf(step)}
      title={title}
      subtitle={subtitle}
      corner={
        onFinishLater ? (
          <TextLink disabled={busy} onClick={onFinishLater}>
            {t("setUp.later")}
          </TextLink>
        ) : undefined
      }
      actions={
        <>
          {onBack ? (
            <TextLink icon="chevron-back" className="setup-back" disabled={busy} onClick={onBack}>
              {t("setUp.back")}
            </TextLink>
          ) : null}
          <div className="setup-on">
            {other ? (
              <TextLink className="setup-back" disabled={busy} onClick={other.onPress}>
                {other.label}
              </TextLink>
            ) : null}
            <Button
              type="submit"
              form={formId}
              size="xl"
              className="setup-continue"
              disabled={isOff}
              aria-busy={busy}
            >
              {mainLabel}
            </Button>
          </div>
        </>
      }
      aside={<PreviewPanel title={previewTitle}>{preview}</PreviewPanel>}
    >
      <form
        id={formId}
        className="setup-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!isOff) onContinue();
        }}
      >
        {children}
        {error ? <FormNote tone="error">{t(error)}</FormNote> : null}
      </form>
    </StepPage>
  );
}
