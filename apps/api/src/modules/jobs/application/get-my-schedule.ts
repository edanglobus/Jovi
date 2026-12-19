// The tech's own taken jobs across their businesses (B138). The database decides businesses, jobs and days.
import type { MySchedule } from "@jovi/shared";
import type { MyScheduleRepo } from "./ports";

export const getMySchedule =
  ({ schedules }: { schedules: MyScheduleRepo }) =>
  (userId: string, from: string | undefined, days: number): Promise<MySchedule> =>
    schedules.read(userId, from, days);
