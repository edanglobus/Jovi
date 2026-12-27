// For the errors of the routes a copy refuses (B661). Apart from passed-jobs.ts, which needs jobs.ts.
import type { RouteError } from "./route";

/** A door that would change what only the business that sent the job decides. */
export const passedJobRefusal = {
  status: 409,
  code: "passed_job",
  when: "This job is a copy of another business's job: that business decides this. Nothing is saved",
} as const satisfies RouteError;
