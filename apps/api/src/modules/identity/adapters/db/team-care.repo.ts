// Postgres side of TeamCareRepo: identity.set_member_notes, list_time_off, add_time_off and
// remove_time_off (migration 20261226010000), set_member_location (20270102020000).
import type { TimeOff } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { AddTimeOffOutcome, TeamCareRepo } from "../../application/ports";

const notesAnswer = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("saved"),
    user_id: z.string(),
    notes: z.string().nullable(),
  }),
  z.object({ outcome: z.literal("not_found") }),
]);

const locationAnswer = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("saved"),
    user_id: z.string(),
    location_on: z.boolean(),
  }),
  z.object({ outcome: z.literal("not_found") }),
]);

const timeOffRow = z
  .object({ id: z.string(), user_id: z.string(), first_day: z.string(), last_day: z.string() })
  .transform(
    (row): TimeOff => ({
      id: row.id,
      userId: row.user_id,
      firstDay: row.first_day,
      lastDay: row.last_day,
    }),
  );

const addAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("saved"), time_off: timeOffRow }),
  z.object({ outcome: z.enum(["not_found", "overlaps", "id_taken"]) }),
]);

export function createTeamCareRepo(db: Db): TeamCareRepo {
  const ask = (userId: string, sql: string, params: unknown[]) =>
    db.asCaller(userId, async (query) => {
      const [row] = await query<{ answer: unknown }>(sql, params);
      return row?.answer;
    });
  return {
    setNotes: async (userId, businessId, memberId, notes) => {
      const answer = notesAnswer.parse(
        await ask(userId, "select identity.set_member_notes($1, $2, $3) as answer", [
          businessId,
          memberId,
          notes,
        ]),
      );
      return answer.outcome === "saved" ? { userId: answer.user_id, notes: answer.notes } : null;
    },
    setLocation: async (userId, businessId, memberId, locationOn) => {
      const answer = locationAnswer.parse(
        await ask(userId, "select identity.set_member_location($1, $2, $3) as answer", [
          businessId,
          memberId,
          locationOn,
        ]),
      );
      return answer.outcome === "saved"
        ? { userId: answer.user_id, locationOn: answer.location_on }
        : null;
    },
    listTimeOff: async (userId, businessId, from) =>
      z
        .array(timeOffRow)
        .parse(
          await ask(userId, "select identity.list_time_off($1, $2) as answer", [businessId, from]),
        ),
    addTimeOff: async (userId, businessId, timeOff): Promise<AddTimeOffOutcome> => {
      const answer = addAnswer.parse(
        await ask(userId, "select identity.add_time_off($1, $2, $3, $4, $5) as answer", [
          businessId,
          timeOff.id,
          timeOff.userId,
          timeOff.firstDay,
          timeOff.lastDay,
        ]),
      );
      return answer.outcome === "saved"
        ? { outcome: "saved", timeOff: answer.time_off }
        : { outcome: answer.outcome };
    },
    removeTimeOff: async (userId, businessId, timeOffId) => {
      await ask(userId, "select identity.remove_time_off($1, $2)", [businessId, timeOffId]);
    },
  };
}
