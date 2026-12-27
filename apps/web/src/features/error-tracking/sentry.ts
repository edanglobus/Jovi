// The only file that knows Sentry on the web. No integrations: Sentry's own would add addresses, clicks and
// console lines. Spec: agent-os/specs/2026-12-27-1430-error-tracking
import {
  cleanReport,
  createReportLimit,
  type ErrorReport,
  errorToReport,
  isReportNoise,
} from "@jovi/shared";
import { BrowserClient, defaultStackParser, makeFetchTransport, Scope } from "@sentry/browser";

export type Send = (error: unknown) => void;

/** Per open page, of the free plan's 5,000 a month. */
const MAX_PER_HOUR = 20;

const isFromExtension = (report: ErrorReport) =>
  (report.exception?.values ?? []).some((one) =>
    one.stacktrace?.frames?.some(({ filename }) => /^[a-z-]+-extension:/.test(filename ?? "")),
  );

export function createSentry(options: {
  dsn: string;
  environment: string;
  release: string | null;
}): Send {
  const mayLeave = createReportLimit({ perHour: MAX_PER_HOUR });
  const client = new BrowserClient({
    dsn: options.dsn,
    environment: options.environment,
    ...(options.release ? { release: options.release } : {}),
    integrations: [],
    stackParser: defaultStackParser,
    // The page's own fetch: without it Sentry opens a hidden frame to find one.
    transport: (to) => makeFetchTransport(to, (url, init) => fetch(url, init)),
    sendClientReports: false,
    // Sentry must not write down the IP address the report comes from.
    dataCollection: { userInfo: false },
    beforeSend: (event) => {
      const report = cleanReport(event, "web");
      return !isFromExtension(report) && mayLeave(report) ? report : null;
    },
  });
  client.init();

  return (error) => {
    if (isReportNoise(error)) return;
    try {
      client.captureException(errorToReport(error), undefined, new Scope());
    } catch {
      // Reporting must never break the page.
    }
  };
}
