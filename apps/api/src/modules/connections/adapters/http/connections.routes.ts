// HTTP side of connections. Every route is signed_in plus assertMember; the database checks live which
// accounts the caller may see or change. Spec: agent-os/specs/2026-12-26-2100-integration-base
import {
  connectIntegration,
  disconnectIntegration,
  finishIntegration,
  listIntegrations,
  startIntegration,
  updateConnection,
} from "@jovi/shared";
import type { Hono } from "hono";
import { AppError, conflict, forbidden, notFound, rateLimited } from "../../../../platform/errors";
import { type AppEnv, assertMember, mountRoute } from "../../../../platform/http";
import type { ConnectAnswer, connectUseCases, StartAnswer } from "../../application/connect";
import type { manageUseCases } from "../../application/manage";

export interface ConnectionRouteDeps {
  connect: ReturnType<typeof connectUseCases>;
  manage: ReturnType<typeof manageUseCases>;
}

const missing = () => notFound("not_found", "Not found");
const unprocessable = (code: string, message: string) =>
  new AppError({ kind: "unprocessable", code, message });

function refused(answer: Extract<ConnectAnswer | StartAnswer, { ok: false }>): AppError {
  switch (answer.error) {
    case "not_found":
      return missing();
    case "feature_off":
      return forbidden("feature_off", "Your plan doesn't have this");
    case "connect_expired":
      return conflict("connect_expired", "This sign in is over. Start again");
    case "already_connected":
      return conflict("already_connected", "This account is connected already");
    case "connect_refused":
      return unprocessable("connect_refused", "The app didn't accept this. Check it and try again");
    case "rate_limited":
      return rateLimited(answer.limit, answer.retryAfterSeconds);
    case "app_unavailable":
      return new AppError({
        kind: "unavailable",
        code: "app_unavailable",
        message: "The app isn't answering. Try again in a few minutes",
        reported: true,
        showMessage: true,
      });
  }
}

export function mountConnectionRoutes(app: Hono<AppEnv>, deps: ConnectionRouteDeps): void {
  const { connect, manage } = deps;

  mountRoute(app, listIntegrations, async ({ caller, params }) => {
    assertMember(caller, params.businessId);
    const integrations = await manage.list(caller.userId, params.businessId);
    if (!integrations) throw missing();
    return { integrations };
  });

  mountRoute(app, startIntegration, async ({ caller, params }) => {
    assertMember(caller, params.businessId);
    const answer = await connect.start({ userId: caller.userId, ...params });
    if (!answer.ok) throw refused(answer);
    return { url: answer.url };
  });

  mountRoute(app, finishIntegration, async ({ caller, params, body }) => {
    assertMember(caller, params.businessId);
    const answer = await connect.finish({ userId: caller.userId, ...params }, body);
    if (!answer.ok) throw refused(answer);
    return { connection: answer.connection };
  });

  mountRoute(app, connectIntegration, async ({ caller, params, body }) => {
    assertMember(caller, params.businessId);
    const answer = await connect.connectKey({ userId: caller.userId, ...params }, body);
    if (!answer.ok) throw refused(answer);
    return { connection: answer.connection };
  });

  mountRoute(app, updateConnection, async ({ caller, params, body }) => {
    assertMember(caller, params.businessId);
    const { businessId, connectionId } = params;
    const answer = await manage.changeSettings(
      caller.userId,
      businessId,
      connectionId,
      body.settings,
    );
    if (answer.ok) return { connection: answer.connection };
    if (answer.error === "not_found") throw missing();
    throw unprocessable("bad_settings", "These settings don't fit this app");
  });

  mountRoute(app, disconnectIntegration, async ({ caller, params }) => {
    assertMember(caller, params.businessId);
    const { businessId, connectionId } = params;
    if (!(await manage.disconnect(caller.userId, businessId, connectionId))) throw missing();
  });
}
