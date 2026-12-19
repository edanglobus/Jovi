// Settle-ups list (F12, B194): closed settlements newest first. The database decides whose.
// Spec: agent-os/specs/2026-12-19-0130-phone-settle-ups
import { err, ok, type Result, type SettleUpsPage } from "@jovi/shared";
import { decodeCursor, pageOfRows } from "../../../platform/cursor";
import type { SettleUpsRepo } from "./ports";

export const listSettleUps =
  ({ settleUps }: { settleUps: SettleUpsRepo }) =>
  async (
    userId: string,
    input: {
      businessId: string;
      techId?: string | undefined;
      limit: number;
      cursor?: string | undefined;
    },
  ): Promise<Result<SettleUpsPage, "bad_cursor" | "not_found">> => {
    const before = input.cursor === undefined ? null : decodeCursor(input.cursor);
    if (input.cursor !== undefined && before === null) return err("bad_cursor");
    // One row more than asked tells whether another page follows.
    const page = await settleUps.page(userId, {
      businessId: input.businessId,
      techId: input.techId ?? null,
      before,
      rows: input.limit + 1,
    });
    if (page.outcome === "not_found") return err("not_found");
    const rows = page.rows.map((r) => ({ at: r.at, id: r.settleUp.id, value: r.settleUp }));
    return ok({ ...pageOfRows(rows, input.limit), timeZone: page.timeZone, techs: page.techs });
  };
