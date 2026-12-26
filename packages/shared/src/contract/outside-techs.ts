// People a business saved with a name and phone and no login (B652, ADR 0024). `techId` is the id
// jobs, money and Insights use. A new one is saved only by sending a job by link (B653).
// Spec: agent-os/specs/2026-12-25-2200-job-by-link (b652.md)
import { z } from "zod";
import { phoneSchema } from "../phone";
import { INVITE_NAME_MAX } from "./identity";
import { defineRoute, pageOf, pageQuerySchema } from "./route";
import { cleanLine } from "./text-inputs";

export const outsideTechSchema = z.object({
  techId: z.uuid(),
  name: z.string(),
  phone: z.string().describe("E.164"),
  techPercent: z
    .int()
    .min(0)
    .max(100)
    .nullable()
    .describe("Their last share, to fill in next time; null: none saved yet"),
  jobs: z.int().min(0).describe("Jobs of the business they have or had, any status"),
  askedToJoinAt: z.iso.datetime().nullable().describe("When they asked for an invite to the app"),
});

export type OutsideTech = z.infer<typeof outsideTechSchema>;

const outsideTechNotFound = {
  status: 404,
  code: "not_found",
  when: "The caller is not in the business, or it has no such outside tech (or they were removed)",
} as const;

export const listOutsideTechs = defineRoute({
  id: "listOutsideTechs",
  method: "get",
  path: "/v1/outside-techs",
  tag: "identity",
  summary:
    "The people with no login a business sends jobs to by link, newest first. Never the team's members. Needs job.assign too",
  access: "team.manage",
  query: pageQuerySchema.extend({ businessId: z.uuid() }),
  response: { status: 200, schema: pageOf(outsideTechSchema) },
  errors: [{ status: 404, code: "not_found", when: "The caller is not in the business" }],
});

const editFields = z.object({
  name: cleanLine(z.string().trim().min(1).max(INVITE_NAME_MAX)).optional(),
  phone: phoneSchema.optional().describe("Typed any way; saved as E.164"),
  techPercent: z.int().min(0).max(100).optional().describe("Filled in next time"),
});

export const editOutsideTech = defineRoute({
  id: "editOutsideTech",
  method: "patch",
  path: "/v1/outside-techs/{techId}",
  tag: "identity",
  summary:
    "Change an outside tech's name, phone or last share; only the fields sent change. Jobs they already have keep their own share",
  access: "team.manage",
  params: z.object({ techId: z.uuid() }),
  body: editFields
    .extend({ businessId: z.uuid() })
    .refine((body) => Object.keys(editFields.shape).some((key) => key in body), {
      message: "Send at least one field to change",
    }),
  response: { status: 200, schema: z.object({ outsideTech: outsideTechSchema }) },
  errors: [
    outsideTechNotFound,
    {
      status: 409,
      code: "already_member",
      when: "The new phone is an active member's. Nothing is saved",
    },
    {
      status: 409,
      code: "outside_tech_phone_taken",
      when: "Another outside tech of this business has the new phone. Nothing is saved",
    },
  ],
});

export type EditOutsideTech = z.infer<typeof editOutsideTech.body>;

export const removeOutsideTech = defineRoute({
  id: "removeOutsideTech",
  method: "delete",
  path: "/v1/outside-techs/{techId}",
  tag: "identity",
  summary:
    "Remove an outside tech and erase their name and phone for good. Jobs, money and ledger lines stay and read as a removed person. Already removed: also 204",
  access: "team.erase",
  params: z.object({ techId: z.uuid() }),
  query: z.object({ businessId: z.uuid() }),
  response: { status: 204 },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or it never had such an outside tech",
    },
    {
      status: 409,
      code: "has_open_job",
      when: "They have a job that is accepted, on the way or arrived. Take it back or close it first",
    },
    {
      status: 409,
      code: "open_balance",
      when: "Their balance is not zero. Settle up first",
    },
  ],
});

export const outsideTechRoutes = [listOutsideTechs, editOutsideTech, removeOutsideTech] as const;
