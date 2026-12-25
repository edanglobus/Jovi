// A failed API call as a thrown error (ApiFailure and valueOrThrow live in @jovi/shared, so a
// plain .ts query in any feature can throw the same class), and whether it got no answer.
import { ApiFailure } from "@jovi/shared";

export { ApiFailure, valueOrThrow } from "@jovi/shared";

/** No answer: offline, the API is down or too slow (B604). A write may still have worked. */
export const isOffline = (error: unknown) =>
  error instanceof ApiFailure && error.code === "service_unavailable";
