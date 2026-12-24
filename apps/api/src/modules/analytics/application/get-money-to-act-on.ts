// Unpaid invoices by age and the last sent estimates (B463), as of today.
// Spec: agent-os/specs/2026-12-24-0530-insights-to-act-on
import { type MoneyToActOn, ok, type Result } from "@jovi/shared";
import { moneyToActOn } from "../domain/money-to-act-on";
import type { MoneyToActOnRepo } from "./ports";

export const getMoneyToActOn =
  ({ moneySums }: { moneySums: MoneyToActOnRepo }) =>
  async (userId: string, businessId: string): Promise<Result<MoneyToActOn, "not_found">> => {
    const read = await moneySums.read(userId, businessId);
    return read.ok ? ok(moneyToActOn(read.value)) : read;
  };
