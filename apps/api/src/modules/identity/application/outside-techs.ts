// Outside techs (B652, ADR 0024): people a business saved with a name and phone and no login.
// A new one is saved only by sending a job by link (B653).
import { err, type OutsideTech, ok, type Result } from "@jovi/shared";
import { z } from "zod";
import { decodeCursorValue, encodeCursorValue } from "../../../platform/cursor";
import type { OutsideTechEdit, OutsideTechsRepo } from "./ports";

interface Deps {
  outsideTechs: OutsideTechsRepo;
}

export interface OutsideTechsPage {
  businessId: string;
  limit: number;
  cursor?: string | undefined;
}

/** Newest first. The cursor holds only an id: a name or phone would land in request logs. */
export const listOutsideTechs =
  ({ outsideTechs }: Deps) =>
  async (
    userId: string,
    { businessId, limit, cursor }: OutsideTechsPage,
  ): Promise<Result<{ items: OutsideTech[]; nextCursor: string | null }, "bad_cursor">> => {
    const beforeId = cursor === undefined ? null : decodeCursorValue(cursor, z.uuid());
    if (cursor !== undefined && beforeId === null) return err("bad_cursor");
    // One row more than asked tells whether another page follows.
    const rows = await outsideTechs.list(userId, { businessId, beforeId, rows: limit + 1 });
    const items = rows.slice(0, limit);
    const last = items.at(-1);
    return ok({
      items,
      nextCursor: rows.length > limit && last ? encodeCursorValue(last.techId) : null,
    });
  };

export type EditOutsideTechError = "already_member" | "outside_tech_phone_taken" | "not_found";

export const editOutsideTech =
  ({ outsideTechs }: Deps) =>
  async (
    userId: string,
    edit: OutsideTechEdit,
  ): Promise<Result<{ outsideTech: OutsideTech }, EditOutsideTechError>> => {
    const answer = await outsideTechs.edit(userId, edit);
    if (answer.outcome === "saved") return ok({ outsideTech: answer.outsideTech });
    return err(answer.outcome);
  };

export type RemoveOutsideTechError = "has_open_job" | "open_balance" | "not_found";

export const removeOutsideTech =
  ({ outsideTechs }: Deps) =>
  async (
    userId: string,
    businessId: string,
    techId: string,
  ): Promise<Result<null, RemoveOutsideTechError>> => {
    const { outcome } = await outsideTechs.remove(userId, businessId, techId);
    return outcome === "removed" ? ok(null) : err(outcome);
  };
