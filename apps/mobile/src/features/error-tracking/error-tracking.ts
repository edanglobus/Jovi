// Sends errors to Sentry (ADR 0005); its iOS part also catches crashes of the app itself. Without a DSN it is not
// started. Never throws: it must not break the app. Spec: agent-os/specs/2026-12-27-1430-error-tracking
import {
  cleanReport,
  codeOf,
  createReportLimit,
  errorToReport,
  hideThrownValue,
  isReportNoise,
} from "@jovi/shared";
import * as Sentry from "@sentry/react-native";
import { config } from "../../config";

/** Per run of the app, of the free plan's 5,000 a month. */
const MAX_PER_HOUR = 20;

let isOn = false;

/** Call once, before the first screen. */
export function startErrorTracking(): void {
  try {
    const dsn = config.EXPO_PUBLIC_SENTRY_DSN;
    if (!dsn) return;
    const mayLeave = createReportLimit({ perHour: MAX_PER_HOUR });
    Sentry.init({
      dsn,
      environment: config.EXPO_PUBLIC_APP_ENV,
      beforeSend: (event, hint) => {
        if (isReportNoise(hint.originalException) || codeOf(hint.originalException) !== null) {
          return null;
        }
        // Sentry's own handlers do not pass `reportError`, so a thrown text is hidden here.
        const report = cleanReport(hideThrownValue(event, hint.originalException), "phone");
        return mayLeave(report) ? report : null;
      },
      // A crash of iOS itself does not pass `beforeSend`: it goes out with the words iOS gives it. So all that
      // could add a customer's data is off, and the Privacy Policy says so.
      sendDefaultPii: false,
      maxBreadcrumbs: 0,
      beforeBreadcrumb: () => null,
      attachScreenshot: false,
      attachViewHierarchy: false,
      enableCaptureFailedRequests: false,
      enableUserInteractionTracing: false,
      enableAutoPerformanceTracing: false,
      enableAutoSessionTracking: false,
      // A slow moment or iOS closing the app is no error, and each would use up the free plan.
      enableAppHangTracking: false,
      enableWatchdogTerminationTracking: false,
      sendClientReports: false,
      initialScope: { tags: { app: "phone" } },
    });
    isOn = true;
  } catch {
    // The app goes on without reports.
  }
}

/** Reports an error nobody expected. An answer of the API is none: the API reports its own. */
export function reportError(error: unknown): void {
  if (!isOn || codeOf(error) !== null || isReportNoise(error)) return;
  try {
    Sentry.captureException(errorToReport(error));
  } catch {
    // The app goes on without reports.
  }
}
