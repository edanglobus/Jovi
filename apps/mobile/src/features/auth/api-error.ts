// A failed API call as a thrown error (ApiFailure and valueOrThrow live in @jovi/shared, so a
// plain .ts query in any feature can throw the same class), and whether it found no network.
import { ApiFailure } from "@jovi/shared";

export { ApiFailure, valueOrThrow } from "@jovi/shared";

/** service_unavailable means nothing reached the API: the phone is offline or the API is down. */
export const isOffline = (error: unknown) =>
  error instanceof ApiFailure && error.code === "service_unavailable";
