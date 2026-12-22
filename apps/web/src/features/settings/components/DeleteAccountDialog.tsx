// Delete my account (B324, design v0-release/web-delete-account): what goes and what blocks, type
// DELETE, the emailed code, then log out. The code step has no picture: it is laid out like the
// approved email code step.
import {
  type DeleteAccountState,
  type DeleteAccountSteps,
  isDeleteWord,
  resendText,
  SMS_CODE_LENGTH,
} from "@jovi/shared";
import { Button, CodeInput, Dialog, FormNote, Input } from "@jovi/ui/web";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { Icon, text } from "../../ui";
import { blockLines, clearLines, closesLines, deleteMessages } from "../account";
import { useDeleteAccount } from "../hooks/use-delete-account";

function Body({ children }: { children: string }) {
  return (
    // A long email wraps inside the dialog on a phone.
    <p
      style={{
        ...text("callout"),
        margin: 0,
        color: "var(--color-text-secondary)",
        overflowWrap: "anywhere",
      }}
    >
      {children}
    </p>
  );
}

/** The soft card with a line each: a check for what will happen, a warning for what blocks. */
function Lines({ lines, isWarning = false }: { lines: string[]; isWarning?: boolean }) {
  return (
    <ul
      style={{
        display: "grid",
        gap: "var(--space-sm)",
        margin: 0,
        padding: "var(--space-md)",
        listStyle: "none",
        borderRadius: "var(--radius-md)",
        background: "var(--color-soft)",
      }}
    >
      {lines.map((line) => (
        <li key={line} style={{ display: "flex", gap: "var(--space-sm)" }}>
          <span style={{ flexShrink: 0, display: "flex", blockSize: "1lh", alignItems: "center" }}>
            <Icon
              name={isWarning ? "warning" : "check"}
              size={16}
              color={isWarning ? "var(--color-status-warning)" : "var(--color-fg-icon)"}
            />
          </span>
          <span style={{ ...text("callout"), color: "var(--color-text-secondary)" }}>{line}</span>
        </li>
      ))}
    </ul>
  );
}

type StepProps = { state: DeleteAccountState; steps: DeleteAccountSteps };

/** Enter in the field is the same press as the red button. */
function PressForm({ onPress, children }: { onPress: () => void; children: ReactNode }) {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onPress();
      }}
      style={{ margin: 0 }}
    >
      {children}
    </form>
  );
}

function CheckStep({ state: { deletion, word, busy }, steps }: StepProps) {
  if (!deletion) return null;
  if (!deletion.canDelete) {
    return (
      <>
        <Body>{t("settings.delete.settleFirst")}</Body>
        <Lines lines={[...blockLines(deletion), ...closesLines(deletion)]} isWarning />
      </>
    );
  }
  return (
    <>
      <Body>{t("settings.delete.erased")}</Body>
      <Lines lines={clearLines(deletion)} />
      <PressForm onPress={() => void steps.askCode()}>
        <Input
          label={t("settings.delete.typeWord")}
          hint={t("settings.delete.codeHint")}
          placeholder={t("settings.delete.word")}
          value={word}
          onChange={(event) => steps.typeWord(event.target.value)}
          disabled={busy !== null}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
        />
      </PressForm>
    </>
  );
}

function CodeStep({ state, steps }: StepProps) {
  const { email, digits, busy, unknown, message, resendIn } = state;
  const { wait } = resendText(resendIn);
  return (
    <>
      <Body>{t(unknown ? "settings.delete.unknown" : "settings.delete.codeBody")}</Body>
      <Body>{t("settings.delete.sentTo", { email })}</Body>
      <PressForm onPress={() => void steps.deleteAccount()}>
        <CodeInput
          label={t("settings.delete.codeLabel")}
          length={SMS_CODE_LENGTH}
          value={digits}
          onChange={steps.typeCode}
          error={message === "code_wrong" ? t(deleteMessages.code_wrong) : undefined}
          disabled={busy !== null}
          autoFocus
        />
      </PressForm>
      {unknown ? null : wait ? (
        <FormNote>{t("settings.delete.resendIn", { time: wait })}</FormNote>
      ) : (
        <div>
          <Button size="sm" onClick={() => void steps.resend()} disabled={busy !== null}>
            {t("settings.delete.resend")}
          </Button>
        </div>
      )}
    </>
  );
}

/** What the buttons at the end do at each step; null: nothing to press. */
function mainButton({ state, steps }: StepProps): ReactNode {
  const { step, busy, message, unknown, word, digits, deletion } = state;
  const tryAgain = t("settings.delete.tryAgain");
  const isStuck = message === "log_out_failed";
  if (step === "failed") return <Button onClick={() => void steps.open()}>{tryAgain}</Button>;
  if (step === "deleted") {
    return isStuck ? <Button onClick={() => void steps.logOut()}>{tryAgain}</Button> : null;
  }
  if (message === "no_login_email" || isStuck) {
    return <Button onClick={() => void steps.logOut()}>{t("settings.delete.logOut")}</Button>;
  }
  if (step === "check" && deletion?.canDelete) {
    return (
      <Button
        variant="destructive"
        disabled={busy !== null || !isDeleteWord(word)}
        onClick={() => void steps.askCode()}
      >
        {t("settings.data.delete")}
      </Button>
    );
  }
  if (step !== "code") return null;
  return (
    <Button
      variant="destructive"
      disabled={busy !== null || digits.length < SMS_CODE_LENGTH}
      onClick={() => void steps.deleteAccount()}
    >
      {unknown || message === "check_failed" ? tryAgain : t("settings.data.delete")}
    </Button>
  );
}

const titles = {
  code: "settings.delete.codeTitle",
  deleted: "settings.delete.done",
} as const;

/** The one line for the step: what went wrong, or what is going on. */
function StatusLine({ state: { step, busy, message } }: { state: DeleteAccountState }) {
  if (step === "failed") {
    return <FormNote tone="error">{t("settings.delete.loadFailed")}</FormNote>;
  }
  if (step === "stopped") return <FormNote tone="error">{t("settings.delete.stopped")}</FormNote>;
  if (busy === "log_out") return <FormNote>{t("settings.delete.loggingOut")}</FormNote>;
  if (step === "loading") return <FormNote>{t("settings.delete.loading")}</FormNote>;
  // A wrong code is said under the code itself.
  if (!message || message === "code_wrong") return null;
  return <FormNote tone="error">{t(deleteMessages[message])}</FormNote>;
}

export function DeleteAccountDialog({ email, onClose }: { email: string; onClose: () => void }) {
  const { steps, state } = useDeleteAccount(email);
  const { step, busy, message } = state;
  // The only way on is log out, also after a log out that failed.
  const onlyLogOut = message === "no_login_email" || message === "log_out_failed";
  const close = () => {
    // False while the delete is on its way, or once the account is gone.
    if (steps.close()) onClose();
  };
  return (
    <Dialog
      open
      // A click outside must not drop what was typed.
      role="alertdialog"
      icon="x"
      iconTone="danger"
      title={t(step === "code" || step === "deleted" ? titles[step] : "settings.delete.title")}
      onOpenChange={(open) => {
        if (!open) close();
      }}
      footer={
        <>
          {step === "deleted" ? null : (
            <Button
              variant="secondary"
              onClick={close}
              disabled={busy === "delete" || busy === "log_out"}
            >
              {t("settings.cancel")}
            </Button>
          )}
          {mainButton({ state, steps })}
        </>
      }
    >
      {step === "check" && !onlyLogOut ? <CheckStep state={state} steps={steps} /> : null}
      {step === "code" && !onlyLogOut ? <CodeStep state={state} steps={steps} /> : null}
      <StatusLine state={state} />
    </Dialog>
  );
}
