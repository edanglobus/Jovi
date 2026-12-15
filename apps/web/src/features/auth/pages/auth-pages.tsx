// The bare auth pages (no sidebar): log in by phone code, and "use the phone app" for techs.
import { useState } from "react";
import { t } from "../../../i18n";
import { AuthCard } from "../components/AuthCard";
import { CodeBoxes } from "../components/CodeBoxes";
import { authStyles } from "../components/styles";
import { useLogIn, useNow } from "../hooks/use-log-in";
import { type CodeStep, type PhoneStep, resendWait } from "../log-in-steps";
import { logOut, offersStayLoggedIn } from "../web-auth";

/** Design: design/web/new-communication-and-system-web/auth-log-in-default.png (phone code). */
export function LogInPage() {
  const logIn = useLogIn();
  const { step } = logIn;
  return (
    <AuthCard title={t("logIn.title")}>
      <p style={authStyles.subtitle}>{t("logIn.subtitle")}</p>
      {step.step === "phone" ? <PhoneForm step={step} logIn={logIn} /> : null}
      {step.step === "code" ? <CodeForm step={step} logIn={logIn} /> : null}
    </AuthCard>
  );
}

type LogIn = ReturnType<typeof useLogIn>;

function PhoneForm({ step, logIn }: { step: PhoneStep; logIn: LogIn }) {
  return (
    <form
      style={authStyles.form}
      onSubmit={(event) => {
        event.preventDefault();
        void logIn.sendCode();
      }}
    >
      <label htmlFor="log-in-phone" style={authStyles.label}>
        {t("logIn.phone.label")}
      </label>
      <div style={authStyles.field}>
        <span>{t("logIn.phone.prefix")}</span>
        <input
          id="log-in-phone"
          type="tel"
          autoComplete="tel-national"
          value={logIn.typedPhone}
          onChange={(event) => logIn.setTypedPhone(event.target.value)}
          placeholder={t("logIn.phone.placeholder")}
          aria-invalid={step.error === "logIn.phone.invalid"}
          style={authStyles.input}
        />
      </div>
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
      {step.error ? (
        <p role="alert" style={authStyles.error}>
          {t(step.error)}
        </p>
      ) : null}
      <button type="submit" disabled={logIn.busy} style={authStyles.button}>
        {t(logIn.busy ? "logIn.phone.sending" : "logIn.phone.send")}
      </button>
      <p style={authStyles.note}>{t("logIn.phone.rates")}</p>
    </form>
  );
}

function CodeForm({ step, logIn }: { step: CodeStep; logIn: LogIn }) {
  const wait = resendWait(step, useNow());
  return (
    <>
      <p style={authStyles.subtitle}>{t("logIn.code.sentTo", { phone: step.shownPhone })}</p>
      <CodeBoxes
        digits={step.digits}
        onChange={(typed) => void logIn.changeCode(step, typed)}
        hasError={step.error !== null}
        disabled={logIn.busy}
        label={t("logIn.code.label")}
      />
      {step.error ? (
        <p role="alert" style={authStyles.error}>
          {t(step.error)}
        </p>
      ) : null}
      {wait ? (
        <p style={authStyles.note}>{t("logIn.code.resendIn", { time: wait })}</p>
      ) : (
        <button type="button" onClick={() => void logIn.resend(step)} style={authStyles.link}>
          {t("logIn.code.resend")}
        </button>
      )}
      <button type="button" onClick={logIn.changeNumber} style={authStyles.link}>
        {t("logIn.code.change")}
      </button>
    </>
  );
}

/** Signed in without owner actions (a tech): the web is for owners (ADR 0016). */
export function UsePhoneAppPage() {
  const [failed, setFailed] = useState(false);
  const tryLogOut = () => {
    setFailed(false);
    // A remembered session that could not be ended keeps the person signed in (B118).
    logOut().catch(() => setFailed(true));
  };
  return (
    <AuthCard title={t("usePhoneApp.title")}>
      <p style={authStyles.subtitle}>{t("usePhoneApp.body")}</p>
      {failed ? (
        <p role="alert" style={authStyles.error}>
          {t("logOut.failed")}
        </p>
      ) : null}
      <button type="button" onClick={tryLogOut} style={authStyles.button}>
        {t("usePhoneApp.logOut")}
      </button>
    </AuthCard>
  );
}
