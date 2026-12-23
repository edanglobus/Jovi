// The page every setup step shares (B322, design v4/onboarding/web-setup-*): the form's side, its
// buttons, and the picture beside it.
import { Button, FormNote, PreviewPanel, StepPage, TextLink } from "@jovi/ui/web";
import { type ReactNode, useId } from "react";
import { type TextKey, t } from "../../../i18n";
import { AppLogo } from "../../brand";
import { SETUP_STEP_COUNT } from "../setup-steps";
import "../setup.css";

export function SetupPage({
  step,
  title,
  subtitle,
  previewTitle,
  preview,
  error,
  busy = false,
  isOff = false,
  onContinue,
  onBack,
  onFinishLater,
  children,
}: {
  step: number;
  title: TextKey;
  subtitle: TextKey;
  previewTitle: TextKey;
  preview: ReactNode;
  /** A line of no single field. */
  error?: TextKey | null;
  busy?: boolean;
  /** Nothing to continue with yet. */
  isOff?: boolean;
  onContinue: () => void;
  onBack?: (() => void) | undefined;
  onFinishLater?: (() => void) | undefined;
  children: ReactNode;
}) {
  const formId = useId();
  return (
    <StepPage
      logo={<AppLogo />}
      step={step}
      stepCount={SETUP_STEP_COUNT}
      stepLabel={t("setUp.step", { step, count: SETUP_STEP_COUNT })}
      title={t(title)}
      subtitle={t(subtitle)}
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
          <Button
            type="submit"
            form={formId}
            size="xl"
            className="setup-continue"
            disabled={isOff}
            aria-busy={busy}
          >
            {t("setUp.continue")}
          </Button>
        </>
      }
      aside={<PreviewPanel title={t(previewTitle)}>{preview}</PreviewPanel>}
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
