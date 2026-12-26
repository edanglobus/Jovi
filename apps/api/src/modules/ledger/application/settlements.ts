// Close week and read settlements (F5). Spec: agent-os/specs/2026-12-14-0700-settlement
import { err, ok, type Result, type Settlement } from "@jovi/shared";
import { decodeCursor, pageOfRows } from "../../../platform/cursor";
import { type OutboxDeliverer, REQUEST_DELIVER_MAX } from "../../../platform/outbox";
import type { SettlementsRepo } from "./ports";

export type CloseSettlementError =
  | "nothing_to_settle"
  | "balance_changed"
  | "idempotency_key_reused";

export const closeSettlement =
  ({
    settlements,
    outbox,
  }: {
    settlements: SettlementsRepo;
    outbox: Pick<OutboxDeliverer, "deliverDue">;
  }) =>
  async (
    userId: string,
    input: { businessId: string; techId: string; seenBalanceCents?: number | undefined },
    once: { key: string; requestHash: string },
  ): Promise<Result<{ settlement: Settlement }, CloseSettlementError>> => {
    const closed = await settlements.close(userId, { ...input, ...once });
    switch (closed.outcome) {
      case "closed":
        // The tech's week_closed push waits in the outbox (B646): send it now, as askFix does.
        await outbox.deliverDue(REQUEST_DELIVER_MAX);
        return ok({ settlement: closed.settlement });
      case "repeat":
        return ok({ settlement: closed.settlement });
      case "nothing_to_settle":
      case "balance_changed":
        return err(closed.outcome);
      case "reused":
        return err("idempotency_key_reused");
    }
  };

export const listSettlements =
  ({ settlements }: { settlements: SettlementsRepo }) =>
  async (
    userId: string,
    input: { businessId: string; techId: string; limit: number; cursor?: string | undefined },
  ): Promise<
    Result<{ items: Settlement[]; nextCursor: string | null }, "bad_cursor" | "not_found">
  > => {
    const before = input.cursor === undefined ? null : decodeCursor(input.cursor);
    if (input.cursor !== undefined && before === null) return err("bad_cursor");
    // One row more than asked tells whether another page follows.
    const page = await settlements.page(userId, {
      businessId: input.businessId,
      techId: input.techId,
      before,
      rows: input.limit + 1,
    });
    if (page.outcome === "not_found") return err("not_found");
    return ok(
      pageOfRows(
        page.settlements.map((row) => ({
          at: row.at,
          id: row.settlement.id,
          value: row.settlement,
        })),
        input.limit,
      ),
    );
  };
