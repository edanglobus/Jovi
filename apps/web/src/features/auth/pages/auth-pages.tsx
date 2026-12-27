// The bare auth pages (no sidebar): log in by email or username and password with forgot
// password (B134), its "Create an account" link (B275), and "use the phone app" for techs.
// Look: design/v4/login (B449).
import { Button, Checkbox, FormNote, Input, TextLink } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { CREATE_ACCOUNT_PATH } from "../auth-gate";
import { AuthPage } from "../components/AuthPage";
import { EmailCode, FormError, lineText, PasswordField } from "../components/form-parts";
import { useLogIn, useNow } from "../hooks/use-log-in";
import { useLogOut } from "../hooks/use-log-out";
import {
  linePlace,
  type PasswordStep,
  type ResetCodeStep,
  type ResetStep,
  resendWait,
} from "../password-steps";
import { offersStayLoggedIn } from "../web-auth";

export function LogInPage() {
  const logIn = useLogIn();
  const { step } = logIn;
  if (step.step === "reset") {
    return (
      <AuthPage title={t("logIn.reset.title")} subtitle={t("logIn.reset.body")}>
        <ResetForm step={step} logIn={logIn} />
      </AuthPage>
    );
  }
  if (step.step === "reset_code") {
    return (
      <AuthPage title={t("logIn.reset.codeTitle")} subtitle={t("logIn.reset.codeBody")}>
        <ResetCodeForm step={step} logIn={logIn} />
      </AuthPage>
    );
  }
  return (
    <AuthPage title={t("logIn.title")} subtitle={t("logIn.subtitle")}>
      {step.step === "password" ? <PasswordForm step={step} logIn={logIn} /> : null}
      <FormNote align="center">
        {t("logIn.newHere")}{" "}
        <TextLink href={CREATE_ACCOUNT_PATH}>{t("logIn.createAccount")}</TextLink>
      </FormNote>
    </AuthPage>
  );
}

type LogIn = ReturnType<typeof useLogIn>;

/** The line, if it belongs to this place. */
const lineAt = (place: ReturnType<typeof linePlace>, { error }: Pick<PasswordStep, "error">) =>
  linePlace(error) === place ? error : null;

function NameField({ step, logIn }: { step: PasswordStep | ResetStep; logIn: LogIn }) {
  return (
    <Input
      label={t("logIn.password.name")}
      size="lg"
      value={logIn.name}
      onChange={(event) => logIn.setName(event.target.value)}
      autoComplete="username"
      autoCapitalize="none"
      spellCheck={false}
      error={lineText(lineAt("name", step))}
    />
  );
}

function PasswordForm({ step, logIn }: { step: PasswordStep; logIn: LogIn }) {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void logIn.submitLogIn();
      }}
    >
      <NameField step={step} logIn={logIn} />
      <PasswordField
        label={t("logIn.password.label")}
        value={logIn.password}
        onChange={(event) => logIn.setPassword(event.target.value)}
        autoComplete="current-password"
        error={lineText(lineAt("password", step))}
        labelEnd={<TextLink onClick={logIn.forgot}>{t("logIn.password.forgot")}</TextLink>}
      />
      {offersStayLoggedIn() ? (
        <Checkbox
          label={t("logIn.stayLoggedIn")}
          checked={logIn.remember}
          onCheckedChange={logIn.setRemember}
        />
      ) : null}
      <FormError error={lineAt("form", step)} />
      <Button type="submit" size="xl" loading={logIn.busy} loadingLabel={t("working.checking")}>
        {t("logIn.password.submit")}
      </Button>
    </form>
  );
}

function ResetForm({ step, logIn }: { step: ResetStep; logIn: LogIn }) {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void logIn.askCode();
      }}
    >
      <NameField step={step} logIn={logIn} />
      <FormError error={lineAt("form", step)} />
      <Button type="submit" size="xl" loading={logIn.busy} loadingLabel={t("working.checking")}>
        {t("logIn.reset.send")}
      </Button>
      <BackToLogIn logIn={logIn} />
    </form>
  );
}

function ResetCodeForm({ step, logIn }: { step: ResetCodeStep; logIn: LogIn }) {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void logIn.save(step);
      }}
    >
      <EmailCode
        step={step}
        busy={logIn.busy}
        wait={resendWait(step, useNow())}
        onChange={(typed) => logIn.changeCode(step, typed)}
        onResend={() => void logIn.resend(step)}
      />
      <PasswordField
        label={t("logIn.newPassword.label")}
        value={logIn.newPassword}
        onChange={(event) => logIn.setNewPassword(event.target.value)}
        autoComplete="new-password"
        hint={t("logIn.newPassword.helper")}
        error={lineText(lineAt("password", step))}
      />
      <FormError error={step.codeError ? null : lineAt("form", step)} />
      <Button type="submit" size="xl" loading={logIn.busy} loadingLabel={t("working.checking")}>
        {t("logIn.newPassword.save")}
      </Button>
      <BackToLogIn logIn={logIn} />
    </form>
  );
}

function BackToLogIn({ logIn }: { logIn: LogIn }) {
  return (
    <TextLink onClick={logIn.back} align="center">
      {t("logIn.reset.back")}
    </TextLink>
  );
}

/** Signed in without owner actions (a tech): the web is for owners (ADR 0016). */
export function UsePhoneAppPage() {
  const { failed, logOut } = useLogOut();
  return (
    <AuthPage title={t("usePhoneApp.title")} subtitle={t("usePhoneApp.body")}>
      <FormError error={failed ? "logOut.failed" : null} />
      <Button size="xl" onClick={() => void logOut()}>
        {t("usePhoneApp.logOut")}
      </Button>
    </AuthPage>
  );
}
