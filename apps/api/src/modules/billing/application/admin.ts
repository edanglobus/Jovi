// The admin page: businesses, one business, its plan and features, the history (B681), the plans and
// the switches (B848). Spec: agent-os/specs/2026-12-25-2350-paid-features, b681.md and b848.md
import {
  type AdminBusiness,
  type AdminChange,
  type AdminPlan,
  err,
  ok,
  type Result,
} from "@jovi/shared";
import { z } from "zod";
import {
  decodeCursor,
  decodeCursorValue,
  encodeCursorValue,
  pageOfRows,
} from "../../../platform/cursor";
import type { Caller } from "../../../platform/http";
import { type OutboxDeliverer, REQUEST_DELIVER_MAX } from "../../../platform/outbox";
import type {
  AdminRepo,
  BusinessesAnswer,
  BusinessRead,
  FeatureWrite,
  PlanAnswer,
  PlanEdit,
  PlanWrite,
  SwitchEdit,
  Switches,
  SwitchRefusal,
  WriteAnswer,
  WriteRefusal,
} from "./ports";

/** The changes shown with one business. The rest is the history of that business. */
const NEWEST_CHANGES = 10;
/** A typing mistake in the year must not become "for ever". */
const END_YEARS_MAX = 5;

const costCursor = z.tuple([z.int().min(0), z.uuid()]);

function isGoodEnd(endsAt: string | null) {
  if (endsAt === null) return true;
  const last = new Date();
  last.setUTCFullYear(last.getUTCFullYear() + END_YEARS_MAX);
  const end = Date.parse(endsAt);
  return end > Date.now() && end <= last.getTime();
}

const withChanges = ({ business, changes }: BusinessRead): AdminBusiness => ({
  ...business,
  changes: pageOfRows(changes, NEWEST_CHANGES),
});

export function adminPage({
  admin,
  outbox,
}: {
  admin: AdminRepo;
  outbox: Pick<OutboxDeliverer, "deliverDue">;
}) {
  // The database wrote the emails' events with the change. Deliver them in the request, while there is
  // a CPU for it; deliverDue never throws, the timer retries.
  const sendEmails = () => outbox.deliverDue(REQUEST_DELIVER_MAX);

  const saved = async <Refusal extends string>(
    answer: WriteAnswer,
  ): Promise<Result<AdminBusiness, WriteRefusal | Refusal>> => {
    if (answer.outcome !== "saved") return err(answer.outcome);
    await sendEmails();
    return ok(withChanges(answer.read));
  };

  return {
    searchBusinesses: async (
      caller: Caller,
      { q, limit, cursor }: { q?: string | undefined; limit: number; cursor?: string | undefined },
    ): Promise<Result<BusinessesAnswer & { nextCursor: string | null }, "bad_cursor">> => {
      const last = cursor === undefined ? null : decodeCursorValue(cursor, costCursor);
      if (cursor !== undefined && last === null) return err("bad_cursor");
      // One row more than asked tells whether another page follows.
      const { items, ...rest } = await admin.businesses(caller, {
        q: q ?? null,
        after: last && { costMicros: last[0], id: last[1] },
        rows: limit + 1,
      });
      const shown = items.slice(0, limit);
      const end = shown.at(-1);
      return ok({
        ...rest,
        items: shown,
        nextCursor:
          items.length > limit && end ? encodeCursorValue([end.costMicros, end.id]) : null,
      });
    },

    getBusiness: async (caller: Caller, businessId: string): Promise<AdminBusiness | null> => {
      const read = await admin.business(caller, businessId, NEWEST_CHANGES + 1);
      return read && withChanges(read);
    },

    setPlan: async (caller: Caller, write: PlanWrite) =>
      saved<never>(await admin.setPlan(caller, write, NEWEST_CHANGES + 1)),

    setFeature: async (
      caller: Caller,
      write: FeatureWrite,
    ): Promise<Result<AdminBusiness, WriteRefusal | "bad_end">> => {
      if (!isGoodEnd(write.wish.endsAt)) return err("bad_end");
      return saved(await admin.setFeature(caller, write, NEWEST_CHANGES + 1));
    },

    listPlans: (caller: Caller): Promise<AdminPlan[]> => admin.plans(caller),

    editPlan: async (caller: Caller, edit: PlanEdit): Promise<PlanAnswer> => {
      const answer = await admin.editPlan(caller, edit);
      if (answer.outcome === "saved") await sendEmails();
      return answer;
    },

    listSwitches: (caller: Caller): Promise<Switches> => admin.switches(caller),

    editSwitch: async (
      caller: Caller,
      edit: SwitchEdit,
    ): Promise<Result<Switches, SwitchRefusal>> => {
      const answer = await admin.editSwitch(caller, edit);
      if (answer.outcome !== "saved") return err(answer.outcome);
      await sendEmails();
      return ok(answer.switches);
    },

    listChanges: async (
      caller: Caller,
      {
        limit,
        cursor,
        businessId,
      }: { limit: number; cursor?: string | undefined; businessId?: string | undefined },
    ): Promise<Result<{ items: AdminChange[]; nextCursor: string | null }, "bad_cursor">> => {
      const before = cursor === undefined ? null : decodeCursor(cursor);
      if (cursor !== undefined && before === null) return err("bad_cursor");
      const rows = await admin.changes(caller, {
        businessId: businessId ?? null,
        before,
        rows: limit + 1,
      });
      return ok(pageOfRows(rows, limit));
    },
  };
}
