// What the analytics module needs from outside: month numbers, goals, the job list, time zones, files.
import type { JobSearch, JobSearchPage, MonthInsights, Result } from "@jovi/shared";

export interface MonthNumbersRepo {
  /** One month (null: the business's current month) and the month before. Not a member: 42501. */
  read(userId: string, businessId: string, month: string | null): Promise<MonthInsights>;
}

export interface MonthlyGoalRepo {
  /** Upserts the caller's goal; null when they are not an active member. */
  set(userId: string, businessId: string, goalCents: number): Promise<number | null>;
}

/** The job list as the jobs module answers it (its door's searchJobs), for the export. */
export type JobListPort = (
  userId: string,
  input: JobSearch,
) => Promise<Result<JobSearchPage, "bad_cursor">>;

export interface TimeZoneRepo {
  /** IANA zone of a business the caller is in; null when they are not. */
  read(userId: string, businessId: string): Promise<string | null>;
}

/** Same shape as the spreadsheet integration's port, kept here because the application layer may not import integrations (boundaries). */
export type SheetCell = string | number | null;
export interface SheetPort {
  write(workbook: {
    sheets: {
      name: string;
      columns: string[];
      rows: SheetCell[][];
      formats?: Record<string, string>;
    }[];
  }): Promise<Uint8Array>;
}
