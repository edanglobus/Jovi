// Save and remove the caller's push token (B73). The token rides in the body: paths are logged.
import { registerPushToken, removePushToken } from "@jovi/shared";
import type { Hono } from "hono";
import { z } from "zod";
import { type AppEnv, type Caller, mountRoute } from "../../../../platform/http";
import type {
  registerPushToken as registerUseCase,
  removePushToken as removeUseCase,
} from "../../application/push-tokens";

export interface PushTokenRouteDeps {
  registerPushToken: ReturnType<typeof registerUseCase>;
  removePushToken: ReturnType<typeof removeUseCase>;
}

/** The session of the verified access token. A missing or odd claim never fails the save (B512). */
const sessionOf = ({ sessionId }: Caller): string | null =>
  z.uuid().safeParse(sessionId).data ?? null;

export function mountPushTokenRoutes(app: Hono<AppEnv>, deps: PushTokenRouteDeps) {
  // noBusinessCheck: a token is the caller's own, for all their businesses.
  mountRoute(app, registerPushToken, async ({ caller, body }) => {
    await deps.registerPushToken(caller.userId, body.token, sessionOf(caller));
  });

  mountRoute(app, removePushToken, async ({ caller, body }) => {
    await deps.removePushToken(caller.userId, body.token);
  });
}
