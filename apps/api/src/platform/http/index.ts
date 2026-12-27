// HTTP plumbing shared by all modules: request ids, access logs, error responses, auth.
export { adminDoor, asAdmin } from "./admin-door";
export { assertCan, assertMember, auth, requirePermission } from "./auth";
export { limitBody } from "./body-limit";
export { gzipJson, noStore } from "./cheap-reads";
export { addressForLimits, clientIp, UNKNOWN_IP } from "./client-ip";
export { type AppEnv, requestContext } from "./context";
export { mountDocs } from "./docs";
export { createErrorHandler, notFoundHandler, toAppError } from "./errors";
export {
  answerPage,
  businessHeader,
  formFields,
  formValue,
  htmlPage,
  messageBody,
  orDownPage,
  type PageBusiness,
  type PageStatus,
  poweredBy,
  seePage,
} from "./public-page";
export { type RateCapOptions, rateCap } from "./rate-cap";
export { mountRoute, type RouteInput, toHonoPath } from "./route";
export { accessTokenOf, type StorageLinkFailure, storageLinkError } from "./storage-link";
export {
  type Caller,
  createSupabaseTokenVerifier,
  rejectAllTokens,
  type TokenVerifier,
} from "./token";
export { createWebHost, type WebHost, type WebHostOptions } from "./web-host";
