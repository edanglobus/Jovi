// Save and remove the caller's push token (B73). Spec: agent-os/specs/2026-12-22-1500-real-push
import type { PushTokensRepo } from "./ports";

export const registerPushToken =
  ({ pushTokens }: { pushTokens: PushTokensRepo }) =>
  (userId: string, token: string, sessionId: string | null) =>
    pushTokens.register(userId, token, sessionId);

export const removePushToken =
  ({ pushTokens }: { pushTokens: PushTokensRepo }) =>
  (userId: string, token: string) =>
    pushTokens.remove(userId, token);
