// May the caller open the admin page now (B680). The door itself: platform/http/admin-door.ts.
import { getAdminDoor } from "@jovi/shared";
import type { Hono } from "hono";
import { type AppEnv, type Caller, mountRoute } from "../../../../platform/http";

export interface AdminDoorRouteDeps {
  adminCodeUntil: (caller: Caller) => Promise<string>;
}

export function mountAdminDoorRoutes(app: Hono<AppEnv>, deps: AdminDoorRouteDeps) {
  mountRoute(app, getAdminDoor, async ({ caller }) => {
    return { codeUntil: await deps.adminCodeUntil(caller) };
  });
}
