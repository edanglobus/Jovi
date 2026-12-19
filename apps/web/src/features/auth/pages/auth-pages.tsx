// The bare auth pages (no sidebar): log in by email or username and password with forgot
// password (B134), and "use the phone app" for techs.
import { type TextKey, t } from "../../../i18n";
import { AuthCard } from "../components/AuthCard";
import { CodeBoxes } from "../components/CodeBoxes";
import { authStyles } from "../components/styles";
import { useLogIn, useNow } from "../hooks/use-log-in";
import { useLogOut } from "../hooks/use-log-out";
import {
  type PasswordStep,
  type ResetCodeStep,
  type ResetStep,
  resendWait,
} from "../password-steps";
import { offersStayLoggedIn } from "../web-auth";

/**
 * Design: design/web/new-team-actions-job-money-insights-and-log-in-web/auth-log-in-no-phone-code.png.
 * Reset steps: the web card with the fields and words of the phone's L.5 and L.6.
 */
export function LogInPage() {
  const logIn = useLogIn();
  const { step } = logIn;
  if (step.step === "reset") {
    return (
      <AuthCard title={t("logIn.reset.title")}>
        <p style={authStyles.subtitle}>{t("logIn.reset.body")}</p>
        <ResetForm step={step} logIn={logIn} />
      </AuthCard>
    );
  }
  if (step.step === "reset_code") {
    return (
      <AuthCard title={t("logIn.reset.title")}>
        <p style={authStyles.subtitle}>{t("logIn.reset.codeBody")}</p>
        <ResetCodeForm step={step} logIn={logIn} />
      </AuthCard>
    );
  }
  return (
    <AuthCard title={t("logIn.title")}>
      <p style={authStyles.subtitle}>{t("logIn.subtitle")}</p>
      {step.step === "password" ? <PasswordForm step={step} logIn={logIn} /> : null}
    </AuthCard>
  );
}

type LogIn = ReturnType<typeof useLogIn>;

function TextField(props: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type: "text" | "password";
  autoComplete: string;
}) {
  return (
    <>
      <label htmlFor={props.id} style={authStyles.label}>
        {props.label}
      </label>
      <div style={authStyles.field}>
        <input
          id={props.id}
          type={props.type}
          autoComplete={props.autoComplete}
          value={props.value}
          onChange={(event) => props.onChange(event.target.value)}
          style={authStyles.input}
        />
      </div>
    </>
  );
}

function ErrorLine({ error }: { error: TextKey | null }) {
  return error ? (
    <p role="alert" style={authStyles.error}>
      {t(error)}
    </p>
  ) : null;
}

function PasswordForm({ step, logIn }: { step: PasswordStep; logIn: LogIn }) {
  return (
    <form
      style={authStyles.form}
      onSubmit={(event) => {
        event.preventDefault();
        void logIn.submitLogIn();
      }}
    >
      <TextField
        id="log-in-name"
        label={t("logIn.password.name")}
        value={logIn.name}
        onChange={logIn.setName}
        type="text"
        autoComplete="username"
      />
      <TextField
        id="log-in-password"
        label={t("logIn.password.label")}
        value={logIn.password}
        onChange={logIn.setPassword}
        type="password"
        autoComplete="current-password"
      />
      {offersStayLoggedIn() ? (
        <label style={authStyles.check}>
          <input
            type="checkbox"
            checked={logIn.remember}
            onChange={(event) => logIn.setRemember(event.target.checked)}
            style={authStyles.checkBox}
          />
          {t("logIn.stayLoggedIn")}
        </label>
      ) : null}
      <ErrorLine error={step.error} />
      <button type="button" onClick={logIn.forgot} style={authStyles.link}>
        {t("logIn.password.forgot")}
      </button>
      <button type="submit" disabled={logIn.busy} style={authStyles.button}>
        {t("logIn.password.submit")}
      </button>
    </form>
  );
}

function ResetForm({ step, logIn }: { step: ResetStep; logIn: LogIn }) {
  return (
    <form
      style={authStyles.form}
      onSubmit={(event) => {
        event.preventDefault();
        void logIn.askCode();
      }}
    >
      <TextField
        id="reset-name"
        label={t("logIn.password.name")}
        value={logIn.name}
        onChange={logIn.setName}
        type="text"
        autoComplete="username"
      />
      <ErrorLine error={step.error} />
      <button type="submit" disabled={logIn.busy} style={authStyles.button}>
        {t("logIn.reset.send")}
      </button>
      <button type="button" onClick={logIn.back} style={authStyles.link}>
        {t("logIn.reset.back")}
      </button>
    </form>
  );
}

function ResetCodeForm({ step, logIn }: { step: ResetCodeStep; logIn: LogIn }) {
  const wait = resendWait(step, useNow());
  return (
    <form
      style={authStyles.form}
      onSubmit={(event) => {
        event.preventDefault();
        void logIn.save(step);
      }}
    >
      <CodeBoxes
        digits={step.digits}
        onChange={(typed) => logIn.changeCode(step, typed)}
        hasError={step.codeError}
        disabled={logIn.busy}
        label={t("logIn.reset.codeLabel")}
      />
      {wait ? (
        <p style={authStyles.note}>{t("logIn.reset.resendIn", { time: wait })}</p>
      ) : (
        <button type="button" onClick={() => void logIn.resend(step)} style={authStyles.link}>
          {t("logIn.reset.resend")}
        </button>
      )}
      <TextField
        id="reset-new-password"
        label={t("logIn.newPassword.label")}
        value={logIn.newPassword}
        onChange={logIn.setNewPassword}
        type="password"
        autoComplete="new-password"
      />
      <p style={authStyles.note}>{t("logIn.newPassword.helper")}</p>
      <ErrorLine error={step.error} />
      <button type="submit" disabled={logIn.busy} style={authStyles.button}>
        {t("logIn.newPassword.save")}
      </button>
      <button type="button" onClick={logIn.back} style={authStyles.link}>
        {t("logIn.reset.back")}
      </button>
    </form>
  );
}

/** Signed in without owner actions (a tech): the web is for owners (ADR 0016). */
export function UsePhoneAppPage() {
  const { failed, logOut } = useLogOut();
  return (
    <AuthCard title={t("usePhoneApp.title")}>
      <p style={authStyles.subtitle}>{t("usePhoneApp.body")}</p>
      {failed ? (
        <p role="alert" style={authStyles.error}>
          {t("logOut.failed")}
        </p>
      ) : null}
      <button type="button" onClick={() => void logOut()} style={authStyles.button}>
        {t("usePhoneApp.logOut")}
      </button>
    </AuthCard>
  );
}
