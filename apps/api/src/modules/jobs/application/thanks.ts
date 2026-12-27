// "Nice work" from who sees every job to the tech of a done one (B867). The database decides who may.
import { err, type MyThanks, ok, type Result } from "@jovi/shared";
import type { ThanksRefusal, ThanksRepo } from "./ports";

export const giveThanks =
  ({ thanks }: { thanks: ThanksRepo }) =>
  async (
    userId: string,
    input: { businessId: string; jobId: string; text?: string | undefined },
  ): Promise<Result<null, ThanksRefusal>> => {
    const answer = await thanks.give(userId, input);
    return answer === "sent" ? ok(null) : err(answer);
  };

export const listMyThanks =
  ({ thanks }: { thanks: ThanksRepo }) =>
  async (userId: string): Promise<{ thanks: MyThanks[] }> => ({
    thanks: await thanks.mine(userId),
  });

export const markThanksSeen =
  ({ thanks }: { thanks: ThanksRepo }) =>
  async (userId: string, thanksId: string): Promise<Result<null, "not_found">> =>
    (await thanks.seen(userId, thanksId)) ? ok(null) : err("not_found");
