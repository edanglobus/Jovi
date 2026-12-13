// Disable a tech (8.6, B29): the business closes to them and all their sessions end.
import { err, type Member, ok, type Result } from "@jovi/shared";
import type { MembersRepo } from "./ports";

export type DisableMemberError = "not_a_technician" | "not_found";

export const disableMember =
  ({ members }: { members: MembersRepo }) =>
  async (
    userId: string,
    businessId: string,
    memberId: string,
  ): Promise<Result<{ member: Member }, DisableMemberError>> => {
    const answer = await members.disable(userId, businessId, memberId);
    if (answer.outcome === "disabled") return ok({ member: answer.member });
    return err(answer.outcome === "not_technician" ? "not_a_technician" : "not_found");
  };
