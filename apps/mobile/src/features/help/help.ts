// The Help screen as plain data (B328): the questions of this person, the way to write to us, their
// feedback, and the version. The steps and the question list are shared with the web (@jovi/shared).
// Spec: agent-os/specs/2026-12-22-2308-help-screens
import {
  type ApiClient,
  type BusinessActions,
  createFeedbackSteps,
  type FeedbackState,
  type HelpQuestion,
  helpQuestions,
  INVITE_DAYS,
  legalUrls,
  type SessionState,
  versionText,
  versionToSend,
} from "@jovi/shared";
import { t } from "../../i18n";
import type { AppVersion } from "./app-version";

export interface HelpView {
  questions: { key: HelpQuestion; question: string; answer: string }[];
  /** Null: no support address in this build. */
  email: { address: string; button: string; failed: string | null } | null;
  /** Null: no business to send it for. */
  feedback: {
    text: string;
    canSend: boolean;
    busy: boolean;
    sent: string | null;
    /** Under `sent`: feedback carries no reply address. */
    needAnswer: string | null;
    error: string | null;
  } | null;
  legal: { label: string; url: string }[];
  /** No app opened the last row tapped. */
  legalFailed: string | null;
  version: string;
}

function errorOf({ step, over }: FeedbackState): string | null {
  switch (step) {
    case "too_long":
      return t("me.help.tooLong", { count: over });
    case "limited":
      return t("me.help.limited");
    case "unknown":
      return t("me.help.unknown");
    case "failed":
      return t("me.help.failed");
    default:
      return null;
  }
}

function legalRows(apiUrl: string | undefined): HelpView["legal"] {
  const urls = legalUrls(apiUrl);
  return urls
    ? [
        { label: t("me.help.terms"), url: urls.terms },
        { label: t("me.help.privacy"), url: urls.privacy },
      ]
    : [];
}

export function createHelp(deps: {
  api: Pick<ApiClient, "call">;
  userId: string;
  session: { state(): SessionState };
  /** From the token, display only: the API decides. */
  businesses: BusinessActions;
  supportEmail: string | undefined;
  apiUrl: string | undefined;
  app: AppVersion;
  device: string;
  newKey: () => string;
  /** Rejects when no app opens it. */
  openUrl: (url: string) => Promise<unknown>;
}) {
  const { app, supportEmail } = deps;
  const businessId = Object.keys(deps.businesses).sort()[0];
  const steps = createFeedbackSteps({
    api: deps.api,
    screen: "me/help",
    appVersion: versionToSend(app.version, app.build),
    device: deps.device,
    newKey: deps.newKey,
    // The phone's client sends whoever is signed in now.
    isSamePerson() {
      const state = deps.session.state();
      return state.status === "signed_in" && state.session.userId === deps.userId;
    },
  });
  const listeners = new Set<() => void>();
  let hasNoEmailApp = false;
  let failedLegalUrl: string | null = null;
  const changed = () => {
    for (const listener of listeners) listener();
  };
  const setNoEmailApp = (next: boolean) => {
    hasNoEmailApp = next;
    changed();
  };
  const setFailedLegalUrl = (next: string | null) => {
    failedLegalUrl = next;
    changed();
  };

  function feedbackView(): HelpView["feedback"] {
    if (!businessId) return null;
    const state = steps.state();
    const isSent = state.step === "sent";
    return {
      text: state.text,
      canSend: state.canSend,
      busy: state.step === "busy",
      sent: isSent ? t("me.help.sent") : null,
      needAnswer: isSent && supportEmail ? t("me.help.needAnswer") : null,
      error: errorOf(state),
    };
  }

  return {
    view: (): HelpView => ({
      questions: helpQuestions("phone", deps.businesses).flatMap((key) =>
        // On the web only.
        key === "export"
          ? []
          : [
              {
                key,
                question: t(`me.help.q.${key}`),
                answer: t(`me.help.a.${key}`, { days: INVITE_DAYS }),
              },
            ],
      ),
      email: supportEmail
        ? {
            address: supportEmail,
            button: t("me.help.emailUs"),
            failed: hasNoEmailApp ? t("me.help.emailFailed", { address: supportEmail }) : null,
          }
        : null,
      feedback: feedbackView(),
      legal: legalRows(deps.apiUrl),
      legalFailed: failedLegalUrl ? t("me.help.legalFailed", { address: failedLegalUrl }) : null,
      version: versionText(app.version, app.build),
    }),
    subscribe(listener: () => void): () => void {
      const stop = steps.subscribe(listener);
      listeners.add(listener);
      return () => {
        stop();
        listeners.delete(listener);
      };
    },
    setText: steps.setText,
    send: () => (businessId ? steps.send(businessId) : Promise.resolve()),
    async emailUs(): Promise<void> {
      if (!supportEmail) return;
      setNoEmailApp(false);
      try {
        await deps.openUrl(`mailto:${supportEmail}`);
      } catch {
        setNoEmailApp(true);
      }
    },
    async openLegal(url: string): Promise<void> {
      setFailedLegalUrl(null);
      try {
        await deps.openUrl(url);
      } catch {
        setFailedLegalUrl(url);
      }
    },
  };
}
