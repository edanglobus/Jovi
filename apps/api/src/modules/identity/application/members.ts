// Disable a member (8.6, B29, B117): the business closes to them; their sessions end only when
// no other active business is left.
// Re-enable (B111): the same membership turns back on. Neither touches a business manager.
// Leave (B116): the caller's own membership ends; the last manager can't leave.
// Erase (B232): on the person's request the owner erases their data in the business.
// Team list (B114): everyone not removed, with role, percent and open jobs.
// Past members (B305): the techs who left on their own, so the owner can erase their data.
import {
  type ErasedMember,
  err,
  type Member,
  ok,
  type PastMember,
  type Result,
  type TeamMember,
} from "@jovi/shared";
import type { MembersRepo } from "./ports";

export type MemberChangeError = "protected_member" | "not_found";

export const disableMember =
  ({ members }: { members: MembersRepo }) =>
  async (
    userId: string,
    businessId: string,
    memberId: string,
  ): Promise<Result<{ member: Member }, MemberChangeError>> => {
    const answer = await members.disable(userId, businessId, memberId);
    if (answer.outcome === "disabled") return ok({ member: answer.member });
    return err(answer.outcome);
  };

export const enableMember =
  ({ members }: { members: MembersRepo }) =>
  async (
    userId: string,
    businessId: string,
    memberId: string,
  ): Promise<Result<{ member: Member }, MemberChangeError>> => {
    const answer = await members.enable(userId, businessId, memberId);
    if (answer.outcome === "enabled") return ok({ member: answer.member });
    return err(answer.outcome);
  };

export type LeaveBusinessError = "last_manager" | "not_found";

export const leaveBusiness =
  ({ members }: { members: MembersRepo }) =>
  async (
    userId: string,
    businessId: string,
  ): Promise<Result<{ member: Member }, LeaveBusinessError>> => {
    const answer = await members.leave(userId, businessId);
    if (answer.outcome === "left") return ok({ member: answer.member });
    return err(answer.outcome);
  };

export type EraseMemberError = "protected_member" | "member_has_started_job" | "not_found";

export const eraseMember =
  ({ members }: { members: MembersRepo }) =>
  async (
    userId: string,
    businessId: string,
    memberId: string,
  ): Promise<Result<{ member: ErasedMember }, EraseMemberError>> => {
    const answer = await members.erase(userId, businessId, memberId);
    if (answer.outcome === "erased") return ok({ member: answer.member });
    return err(answer.outcome);
  };

export const listMembers =
  ({ members }: { members: MembersRepo }) =>
  async (userId: string, businessId: string): Promise<{ members: TeamMember[] }> => ({
    members: await members.list(userId, businessId),
  });

export const listPastMembers =
  ({ members }: { members: MembersRepo }) =>
  async (userId: string, businessId: string): Promise<{ pastMembers: PastMember[] }> => ({
    pastMembers: await members.listPast(userId, businessId),
  });
