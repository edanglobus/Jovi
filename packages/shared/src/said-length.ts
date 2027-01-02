// A job's length is said only when somebody set one (B1024). Spec: agent-os/specs/2027-01-02-0805-length-only-when-set

/**
 * The minutes to say, or null. The usual length of the job type is a guess for the calendar: nobody chose it, so it
 * is not said. Null too while the usual length is not known (a copy saved by an older app).
 */
export const saidLength = (minutes: number, usualMinutes: number | undefined): number | null =>
  usualMinutes === undefined || minutes === usualMinutes ? null : minutes;
