// Door of the error-tracking feature (B860): errors in the browser go to Sentry when a DSN is set.
export { reportError, startErrorTracking } from "./error-tracking";
