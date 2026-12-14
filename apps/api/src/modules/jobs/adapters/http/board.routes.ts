// HTTP side of the owner's board (spec 2026-12-14-1720-owner-board).
import { getBoard as getBoardRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { getBoard } from "../../application/get-board";

export interface BoardRouteDeps {
  getBoard: ReturnType<typeof getBoard>;
}

export function mountBoardRoutes(app: Hono<AppEnv>, deps: BoardRouteDeps) {
  mountRoute(app, getBoardRoute, async ({ caller, query }) => {
    assertCan(caller, query.businessId, "job.view_all");
    return deps.getBoard(caller.userId, query.businessId);
  });
}
