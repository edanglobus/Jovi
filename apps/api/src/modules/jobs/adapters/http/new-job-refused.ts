// The answer when a new job is not saved: createJob, and a tech's own add (B435).
import { AppError, conflict, validationFailed } from "../../../../platform/errors";
import type { CreateJobError } from "../../application/create-job";

export function newJobRefused(error: CreateJobError): AppError {
  switch (error.code) {
    case "invalid":
      return validationFailed(error.problems);
    case "open_job_exists":
      // The app shows the warning, then sends again with allowOpenJob (F1).
      return new AppError({
        kind: "conflict",
        code: "open_job_exists",
        message: "This phone already has an open job. Send again to create another one",
        details: error.openJobIds.map((id) => ({ path: "openJobIds", message: id })),
      });
    case "job_id_taken":
      return conflict("job_id_taken", "This job id is already used. Make a new id and try again");
  }
}
