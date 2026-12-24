// The data that comes with a push (B361, B389). It passed through the phone, so nothing in it is
// trusted: the ids say what to ask for, rights come from the session.
// Spec: agent-os/specs/2026-12-24-0430-push-opens-job
import { isUuid } from "@jovi/shared";

export interface PushData {
  notificationId: string;
  businessId: string;
  /** Who the push was sent to. */
  userId: string;
  /** Null: the notice is not about a job. */
  jobId: string | null;
  /** May be one this build does not know. */
  category: string;
}

const isId = (value: unknown): value is string => typeof value === "string" && isUuid(value);

const fieldsOf = (data: unknown): Record<string, unknown> =>
  typeof data === "object" && data !== null ? (data as Record<string, unknown>) : {};

/** Who the push was sent to, or null when the data does not say. */
export function pushUserId(data: unknown): string | null {
  const { userId } = fieldsOf(data);
  return isId(userId) ? userId : null;
}

/** Null: data we did not send. */
export function readPushData(data: unknown): PushData | null {
  const { notificationId, businessId, jobId, category } = fieldsOf(data);
  const userId = pushUserId(data);
  if (!isId(notificationId) || !isId(businessId) || userId === null) return null;
  if (typeof category !== "string" || (jobId !== null && !isId(jobId))) return null;
  return { notificationId, businessId, userId, jobId, category };
}
