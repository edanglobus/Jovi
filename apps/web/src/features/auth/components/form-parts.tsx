// Small pieces the log in, create account and reset forms share (B449).
import { SMS_CODE_LENGTH } from "@jovi/shared";
import {
  CodeInput,
  FormNote,
  PasswordInput,
  type PasswordInputProps,
  TextLink,
} from "@jovi/ui/web";
import { type TextKey, t } from "../../../i18n";

/** The words of a line, for an Input's `error`. */
export const lineText = (error: TextKey | null | undefined) => (error ? t(error) : undefined);

/** A line that belongs to no field, read out at once. */
export function FormError({ error }: { error: TextKey | null }) {
  return error ? <FormNote tone="error">{t(error)}</FormNote> : null;
}

export function PasswordField(props: Omit<PasswordInputProps, "showLabel" | "hideLabel" | "size">) {
  return (
    <PasswordInput
      {...props}
      size="lg"
      showLabel={t("logIn.password.show")}
      hideLabel={t("logIn.password.hide")}
    />
  );
}

/** The emailed code, then "resend in 0:24" or the resend button. */
export function EmailCode({
  step,
  busy,
  wait,
  onChange,
  onResend,
}: {
  step: { digits: string; codeError: boolean; error: TextKey | null };
  busy: boolean;
  /** Time left before a new code can be asked, null when it can. */
  wait: string | null;
  onChange: (typed: string) => void;
  onResend: () => void;
}) {
  return (
    <>
      <CodeInput
        label={t("logIn.reset.codeLabel")}
        length={SMS_CODE_LENGTH}
        value={step.digits}
        onChange={onChange}
        error={step.codeError ? lineText(step.error) : undefined}
        disabled={busy}
        autoFocus
      />
      {wait ? (
        <FormNote>{t("logIn.reset.resendIn", { time: wait })}</FormNote>
      ) : (
        <TextLink onClick={onResend} align="start">
          {t("logIn.reset.resend")}
        </TextLink>
      )}
    </>
  );
}
