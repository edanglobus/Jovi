// Create account by email, then the emailed code (B275). Thin: the steps are `sign-up-steps.ts`,
// the state `use-create-account.ts`.
import { t } from "../../../i18n";
import { LOG_IN_PATH } from "../auth-gate";
import { AuthCard } from "../components/AuthCard";
import { AuthField, ErrorLine } from "../components/AuthField";
import { CodeBoxes } from "../components/CodeBoxes";
import { authStyles } from "../components/styles";
import { useCreateAccount } from "../hooks/use-create-account";
import { useNow } from "../hooks/use-log-in";
import { type SignUpCodeStep, type SignUpFormStep, signUpResendWait } from "../sign-up-steps";

type CreateAccount = ReturnType<typeof useCreateAccount>;

/**
 * Design: design/web/new-team-actions-job-money-insights-and-log-in-web/auth-create-account-default.png.
 * Code step: the web card with the words of the phone's L.4 Email code.
 */
export function CreateAccountPage() {
  const signUp = useCreateAccount();
  const { step } = signUp;
  if (step.step === "code") {
    return (
      <AuthCard title={t("signUp.code.title")}>
        <CodeForm step={step} signUp={signUp} />
      </AuthCard>
    );
  }
  // Signed in: the gate moves on to setup; the form stays until it does.
  const formStep: SignUpFormStep =
    step.step === "form" ? step : { step: "form", lines: {}, error: null };
  return (
    <AuthCard title={t("signUp.title")}>
      <p style={authStyles.subtitle}>{t("signUp.subtitle")}</p>
      <SignUpFormFields step={formStep} signUp={signUp} />
      <p style={authStyles.switchLine}>
        {t("signUp.haveAccount")}{" "}
        <a href={LOG_IN_PATH} style={authStyles.switchLink}>
          {t("signUp.logIn")}
        </a>
      </p>
    </AuthCard>
  );
}

function SignUpFormFields({ step, signUp }: { step: SignUpFormStep; signUp: CreateAccount }) {
  const { form } = signUp;
  return (
    <form
      style={authStyles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void signUp.sendCode();
      }}
    >
      <AuthField
        id="sign-up-name"
        label={t("signUp.name")}
        value={form.name}
        onChange={signUp.setName}
        type="text"
        autoComplete="name"
        error={step.lines.name}
      />
      <AuthField
        id="sign-up-email"
        label={t("signUp.email")}
        value={form.email}
        onChange={signUp.setEmail}
        type="email"
        autoComplete="email"
        error={step.lines.email}
      />
      <AuthField
        id="sign-up-phone"
        label={t("signUp.phone")}
        value={form.phone}
        onChange={signUp.setPhone}
        type="tel"
        autoComplete="tel"
        helper={t("signUp.phoneHelper")}
        error={step.lines.phone}
      />
      <AuthField
        id="sign-up-password"
        label={t("signUp.password")}
        value={form.password}
        onChange={signUp.setPassword}
        type="password"
        autoComplete="new-password"
        helper={t("signUp.passwordHelper")}
        error={step.lines.password}
      />
      <ErrorLine error={step.error} />
      <button type="submit" disabled={signUp.busy} style={authStyles.button}>
        {t("signUp.send")}
      </button>
    </form>
  );
}

function CodeForm({ step, signUp }: { step: SignUpCodeStep; signUp: CreateAccount }) {
  const wait = signUpResendWait(step, useNow());
  return (
    <form
      style={authStyles.form}
      onSubmit={(event) => {
        event.preventDefault();
        void signUp.finish(step);
      }}
    >
      <p style={authStyles.sentTo}>
        {t("signUp.code.sentTo", { email: step.form.email.trim().toLowerCase() })}
        <button type="button" onClick={signUp.edit} style={authStyles.link}>
          {t("signUp.code.edit")}
        </button>
      </p>
      <CodeBoxes
        digits={step.digits}
        onChange={(typed) => signUp.changeCode(step, typed)}
        hasError={step.codeError}
        disabled={signUp.busy}
        label={t("logIn.reset.codeLabel")}
      />
      {wait ? (
        <p style={authStyles.note}>{t("logIn.reset.resendIn", { time: wait })}</p>
      ) : (
        <button type="button" onClick={() => void signUp.resend(step)} style={authStyles.link}>
          {t("logIn.reset.resend")}
        </button>
      )}
      <ErrorLine error={step.error} />
      <button type="submit" disabled={signUp.busy} style={authStyles.button}>
        {t("signUp.code.submit")}
      </button>
    </form>
  );
}
