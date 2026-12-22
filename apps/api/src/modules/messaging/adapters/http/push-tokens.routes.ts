// Save and remove the caller's push token (B73). The token rides in the body: paths are logged.
import { registerPushToken, removePushToken } from "@jovi/shared";
import type { Hono } from "hono";
import { type AppEnv, mountRoute } from "../../../../platform/http";
import type {
  registerPushToken as registerUseCase,
  removePushToken as removeUseCase,
} from "../../application/push-tokens";

export interface PushTokenRouteDeps {
  registerPushToken: ReturnType<typeof registerUseCase>;
  removePushToken: ReturnType<typeof removeUseCase>;
}

export function mountPushTokenRoutes(app: Hono<AppEnv>, deps: PushTokenRouteDeps) {
  // noBusinessCheck: a token is the caller's own, for all their businesses.
  mountRoute(app, registerPushToken, async ({ caller, body }) => {
    await deps.registerPushToken(caller.userId, body.token);
  });

  mountRoute(app, removePushToken, async ({ caller, body }) => {
    await deps.removePushToken(caller.userId, body.token);
  });
}
