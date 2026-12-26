// What the team keeps about a person (B624): private notes, whether their phone
// may ask for location (B802), and days off that the calendar and the
// lists of techs show. Days off stop no job: an owner may have agreed on one with the tech.
import { err, ok, type Result, type TimeOff } from "@jovi/shared";
import type { TeamCareRepo } from "./ports";

type Deps = { care: TeamCareRepo };

export const setMemberNotes =
  ({ care }: Deps) =>
  async (
    userId: string,
    businessId: string,
    memberId: string,
    notes: string,
  ): Promise<Result<{ member: { userId: string; notes: string | null } }, "not_found">> => {
    const member = await care.setNotes(userId, businessId, memberId, notes);
    return member ? ok({ member }) : err("not_found");
  };

/** Off for everyone at first. On, the person still chooses on their phone (B802). */
export const setMemberLocation =
  ({ care }: Deps) =>
  async (
    userId: string,
    businessId: string,
    memberId: string,
    locationOn: boolean,
  ): Promise<Result<{ member: { userId: string; locationOn: boolean } }, "not_found">> => {
    const member = await care.setLocation(userId, businessId, memberId, locationOn);
    return member ? ok({ member }) : err("not_found");
  };

export const listTimeOff =
  ({ care }: Deps) =>
  async (userId: string, businessId: string, from: string): Promise<{ timeOff: TimeOff[] }> => ({
    timeOff: await care.listTimeOff(userId, businessId, from),
  });

export type AddTimeOffError = "not_found" | "overlaps" | "id_taken";

export const addTimeOff =
  ({ care }: Deps) =>
  async (
    userId: string,
    businessId: string,
    timeOff: TimeOff,
  ): Promise<Result<{ timeOff: TimeOff }, AddTimeOffError>> => {
    const answer = await care.addTimeOff(userId, businessId, timeOff);
    return answer.outcome === "saved" ? ok({ timeOff: answer.timeOff }) : err(answer.outcome);
  };

export const removeTimeOff =
  ({ care }: Deps) =>
  (userId: string, businessId: string, timeOffId: string): Promise<void> =>
    care.removeTimeOff(userId, businessId, timeOffId);
