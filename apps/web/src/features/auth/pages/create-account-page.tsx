// Create account by email, then the emailed code (B275). Thin: the steps are `sign-up-steps.ts`,
// the state `use-create-account.ts`. Look: design/v4/login (B449).
import { LEGAL_PAGES } from "@jovi/shared";
import { Button, FormNote, Input, PhoneInput, TextLink } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../new-look";
import { LOG_IN_PATH } from "../auth-gate";
import { AuthPage } from "../components/AuthPage";
import { EmailCode, FormError, lineText, PasswordField } from "../components/form-parts";
import { LegalLink } from "../components/LegalLink";
import { useCreateAccount } from "../hooks/use-create-account";
import { useNow } from "../hooks/use-log-in";
import { type SignUpCodeStep, type SignUpFormStep, signUpResendWait } from "../sign-up-steps";

type CreateAccount = ReturnType<typeof useCreateAccount>;

export function CreateAccountPage() {
  const isNewLook = useIsNewLook();
  const signUp = useCreateAccount({ goesOn: isNewLook });
  const { step } = signUp;
  if (step.step === "code") {
    return (
      <AuthPage
        title={t("signUp.code.title")}
        subtitle={
          <>
            {t("signUp.code.sentTo", { email: step.form.email.trim().toLowerCase() })}{" "}
            <TextLink disabled={signUp.busy} onClick={signUp.edit}>
              {t("signUp.code.edit")}
            </TextLink>
          </>
        }
      >
        <CodeForm step={step} signUp={signUp} goesOn={isNewLook} />
      </AuthPage>
    );
  }
  // Signed in: the gate moves on to setup; the form stays until it does.
  const formStep: SignUpFormStep =
    step.step === "form" ? step : { step: "form", lines: {}, error: null };
  return (
    <AuthPage title={t("signUp.title")} subtitle={t("signUp.subtitle")}>
      <SignUpFormFields step={formStep} signUp={signUp} />
      <FormNote align="center">
        {t("signUp.haveAccount")} <TextLink href={LOG_IN_PATH}>{t("signUp.logIn")}</TextLink>
      </FormNote>
    </AuthPage>
  );
}

function SignUpFormFields({ step, signUp }: { step: SignUpFormStep; signUp: CreateAccount }) {
  const { form } = signUp;
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void signUp.sendCode();
      }}
    >
      <Input
        label={t("signUp.name")}
        size="lg"
        value={form.name}
        onChange={(event) => signUp.setName(event.target.value)}
        autoComplete="name"
        error={lineText(step.lines.name)}
      />
      <Input
        label={t("signUp.email")}
        size="lg"
        value={form.email}
        onChange={(event) => signUp.setEmail(event.target.value)}
        type="email"
        autoComplete="email"
        error={lineText(step.lines.email)}
      />
      <PhoneInput
        label={t("signUp.phone")}
        countries={{ label: t("phone.country") }}
        size="lg"
        value={form.phone}
        onValueChange={signUp.setPhone}
        autoComplete="tel"
        hint={t("signUp.phoneHelper")}
        error={lineText(step.lines.phone)}
      />
      <PasswordField
        label={t("signUp.password")}
        value={form.password}
        onChange={(event) => signUp.setPassword(event.target.value)}
        autoComplete="new-password"
        hint={t("signUp.passwordHelper")}
        error={lineText(step.lines.password)}
      />
      <FormError error={step.error} />
      <Button type="submit" size="xl" loading={signUp.busy} loadingLabel={t("working.checking")}>
        {t("signUp.send")}
      </Button>
      {LEGAL_PAGES.areLive ? <Agree /> : null}
    </form>
  );
}

/** Making an account is the yes to both pages (B325). */
function Agree() {
  return (
    <FormNote align="center">
      {t("signUp.agree")} <LegalLink page="terms">{t("legal.termsOfService")}</LegalLink>{" "}
      {t("signUp.agreeAnd")} <LegalLink page="privacy">{t("legal.privacyPolicy")}</LegalLink>
      {t("signUp.agreeEnd")}
    </FormNote>
  );
}

function CodeForm({
  step,
  signUp,
  goesOn,
}: {
  step: SignUpCodeStep;
  signUp: CreateAccount;
  goesOn: boolean;
}) {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void signUp.finish(step);
      }}
    >
      <EmailCode
        step={step}
        busy={signUp.busy}
        wait={signUpResendWait(step, useNow())}
        onChange={(typed) => signUp.changeCode(step, typed)}
        onResend={() => void signUp.resend(step)}
      />
      {goesOn ? <FormNote>{t("signUp.code.goesOn")}</FormNote> : null}
      <FormError error={step.codeError ? null : step.error} />
      <Button type="submit" size="xl" loading={signUp.busy} loadingLabel={t("working.checking")}>
        {t("signUp.code.submit")}
      </Button>
    </form>
  );
}
