// Connections: a business's or a person's own accounts at other apps.
// Spec: agent-os/specs/2026-12-26-2100-integration-base
import { z } from "zod";
import { featureOffError } from "../paid-features";
import { defineRoute } from "./route";

export const appGroups = [
  "calendar",
  "accounting",
  "payments",
  "phone",
  "messages",
  "reviews",
  "automation",
] as const;
export type AppGroup = (typeof appGroups)[number];

/** Plain words only, like which calendar. The API checks them with the app's own rules. */
const settingsSchema = z.record(z.string().min(1).max(60), z.string().max(500));

export const connectionSchema = z.object({
  id: z.uuid(),
  app: z.string(),
  status: z.enum(["active", "broken"]).describe("broken: connect it again"),
  accountLabel: z.string().nullable().describe("What the owner knows the account by"),
  settings: settingsSchema,
  connectedAt: z.iso.datetime(),
  lastOkAt: z.iso.datetime().nullable(),
});
export type Connection = z.infer<typeof connectionSchema>;

export const integrationSchema = z.object({
  id: z.string(),
  name: z.string(),
  group: z.enum(appGroups),
  account: z.enum(["business", "person"]).describe("Whose account it is"),
  connectBy: z.enum(["sign_in", "key", "user_and_password"]),
  does: z.enum(["sends", "reads", "both"]),
  connections: z.array(connectionSchema),
});
export type Integration = z.infer<typeof integrationSchema>;

const businessParams = z.object({ businessId: z.uuid() });
const appParams = businessParams.extend({ appId: z.string().regex(/^[a-z][a-z0-9_]{1,39}$/) });
const connectionParams = businessParams.extend({ connectionId: z.uuid() });
const connected = { status: 201, schema: z.object({ connection: connectionSchema }) } as const;

const notFound = {
  status: 404,
  code: "not_found",
  when: "The caller may not see this, or it is not there",
} as const;
const alreadyConnected = {
  status: 409,
  code: "already_connected",
  when: "This account is connected already, here or in another business",
} as const;
const refused = {
  status: 422,
  code: "connect_refused",
  when: "The app refused the sign in or the key",
} as const;
const unavailable = {
  status: 503,
  code: "app_unavailable",
  when: "The app did not answer. Try again",
} as const;
const tooMany = {
  status: 429,
  code: "rate_limited",
  when: "Too many tries to connect in an hour. Retry-After gives the seconds to wait",
} as const;

// Every route is `signed_in` plus assertMember: a business's account needs business.manage, a
// person's own needs only an active membership. The database checks which one, live.
export const listIntegrations = defineRoute({
  id: "listIntegrations",
  method: "get",
  path: "/v1/businesses/{businessId}/integrations",
  tag: "connections",
  summary: "The apps this business or person can connect, each with its connections",
  access: "signed_in",
  params: businessParams,
  response: { status: 200, schema: z.object({ integrations: z.array(integrationSchema) }) },
  errors: [notFound],
});

export const startIntegration = defineRoute({
  id: "startIntegration",
  method: "post",
  path: "/v1/businesses/{businessId}/integrations/{appId}/start",
  tag: "connections",
  summary: "Start a sign in at the app. Open the url; finish within 10 minutes",
  access: "signed_in",
  params: appParams,
  response: { status: 200, schema: z.object({ url: z.url() }) },
  errors: [notFound, featureOffError, tooMany],
});

export const finishIntegration = defineRoute({
  id: "finishIntegration",
  method: "post",
  path: "/v1/businesses/{businessId}/integrations/{appId}/finish",
  tag: "connections",
  summary: "Finish a sign in with what the app sent back. Only the person who started it",
  access: "signed_in",
  params: appParams,
  body: z.object({ state: z.string().min(1).max(200), code: z.string().min(1).max(4096) }),
  response: connected,
  errors: [
    notFound,
    featureOffError,
    {
      status: 409,
      code: "connect_expired",
      when: "The sign in was used, is over 10 minutes old, or was started by someone else",
    },
    alreadyConnected,
    refused,
    unavailable,
  ],
});

export const connectIntegration = defineRoute({
  id: "connectIntegration",
  method: "post",
  path: "/v1/businesses/{businessId}/integrations/{appId}/connect",
  tag: "connections",
  summary:
    "Connect with a key, or a user and an app password. Checked at the app before it is saved",
  access: "signed_in",
  params: appParams,
  body: z.object({
    key: z.string().trim().min(1).max(4096),
    user: z.string().trim().min(1).max(320).optional(),
  }),
  response: connected,
  errors: [notFound, featureOffError, alreadyConnected, refused, tooMany, unavailable],
});

export const updateConnection = defineRoute({
  id: "updateConnection",
  method: "patch",
  path: "/v1/businesses/{businessId}/connections/{connectionId}",
  tag: "connections",
  summary: "Change the settings of a connection, like which calendar",
  access: "signed_in",
  params: connectionParams,
  body: z.object({ settings: settingsSchema }),
  response: { status: 200, schema: z.object({ connection: connectionSchema }) },
  errors: [
    notFound,
    { status: 422, code: "bad_settings", when: "The app does not know these settings" },
  ],
});

export const disconnectIntegration = defineRoute({
  id: "disconnectIntegration",
  method: "delete",
  path: "/v1/businesses/{businessId}/connections/{connectionId}",
  tag: "connections",
  summary: "Disconnect. The app's key is deleted here at once",
  access: "signed_in",
  params: connectionParams,
  response: { status: 204 },
  errors: [notFound],
});

export const connectionRoutes = [
  listIntegrations,
  startIntegration,
  finishIntegration,
  connectIntegration,
  updateConnection,
  disconnectIntegration,
] as const;
