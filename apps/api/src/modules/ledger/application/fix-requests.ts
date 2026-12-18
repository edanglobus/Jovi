// A tech asks the owner to fix a done job's amount (8.6). The ask changes no money; the owner's
// correction answers it. Spec: agent-os/specs/2026-12-15-1025-ask-amount-fix
import { err, type FixReason, type FixRequest, type JobLine, ok, type Result } from "@jovi/shared";
import { decodeCursor, pageOfRows } from "../../../platform/cursor";
import type { OutboxDeliverer } from "../../../platform/outbox";
import type { FixRequestsRepo } from "./ports";

export type FixRequestError =
  | "not_found"
  | "illegal_status_change"
  | "fix_already_asked"
  | "idempotency_key_reused";

export const getJobLine =
  ({ fixRequests }: { fixRequests: FixRequestsRepo }) =>
  async (
    userId: string,
    input: { businessId: string; jobId: string },
  ): Promise<Result<JobLine, "not_found" | "illegal_status_change">> => {
    const found = await fixRequests.jobLine(userId, input.businessId, input.jobId);
    switch (found.outcome) {
      case "ok":
        return ok(found.line);
      case "not_found":
        return err("not_found");
      case "illegal":
        return err("illegal_status_change");
    }
  };

/** Rows one ask delivers; the timer takes the rest. Technical default, as for hand-backs. */
const REQUEST_DELIVER_MAX = 5;

export const askFix =
  ({
    fixRequests,
    outbox,
  }: {
    fixRequests: FixRequestsRepo;
    outbox: Pick<OutboxDeliverer, "deliverDue">;
  }) =>
  async (
    userId: string,
    input: { businessId: string; jobId: string; reason: FixReason; note: string | null },
    once: { key: string; requestHash: string },
  ): Promise<Result<FixRequest, FixRequestError>> => {
    // An empty note after trim says nothing: keep none.
    const note = input.note === null || input.note === "" ? null : input.note;
    const asked = await fixRequests.ask(userId, { ...input, note, ...once });
    switch (asked.outcome) {
      case "asked":
        // The fix_requested pushes wait in the outbox (B197): send them now, while Cloud Run
        // gives the CPU. deliverDue never throws; the timer retries.
        await outbox.deliverDue(REQUEST_DELIVER_MAX);
        return ok(asked.fixRequest);
      case "repeat":
        return ok(asked.fixRequest);
      case "fix_already_asked":
        return err("fix_already_asked");
      case "not_found":
        return err("not_found");
      case "illegal":
        return err("illegal_status_change");
      case "reused":
        return err("idempotency_key_reused");
    }
  };

export const listFixRequests =
  ({ fixRequests }: { fixRequests: FixRequestsRepo }) =>
  async (
    userId: string,
    input: {
      businessId: string;
      state: "open" | "all";
      limit: number;
      cursor?: string | undefined;
    },
  ): Promise<Result<{ items: FixRequest[]; nextCursor: string | null }, "bad_cursor">> => {
    const before = input.cursor === undefined ? null : decodeCursor(input.cursor);
    if (input.cursor !== undefined && before === null) return err("bad_cursor");
    // One row more than asked tells whether another page follows.
    const rows = await fixRequests.page(userId, {
      businessId: input.businessId,
      state: input.state,
      before,
      rows: input.limit + 1,
    });
    return ok(
      pageOfRows(
        rows.map((row) => ({ at: row.at, id: row.fixRequest.id, value: row.fixRequest })),
        input.limit,
      ),
    );
  };
