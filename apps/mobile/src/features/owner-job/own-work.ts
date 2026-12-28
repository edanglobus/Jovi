// A job the owner does themselves (B903). The tech-job feature moves it, and it already reads this one, so its parts are
// handed in, as the close page is (./screens/OwnerJobCloseScreen).
import type { JobDetail, JobStatus } from "@jovi/shared";
import type { ComponentType, ReactElement } from "react";

export interface OwnStep {
  /** Where they are: a move saved on the phone wins. */
  status: JobStatus;
  /** What waits on the phone, or that the customer was not told. */
  notice: ReactElement | null;
  /** The one next step. */
  footer: ReactElement | undefined;
}

export interface OwnParts {
  /** Around the page of a job that is theirs to do. */
  Work: ComponentType<{ job: JobDetail; children: (own: OwnStep) => ReactElement }>;
  /** With no connection: the job from the copy on this phone, or `children` when there is none. */
  Offline: ComponentType<{ businessId: string; jobId: string; children: ReactElement }>;
}
