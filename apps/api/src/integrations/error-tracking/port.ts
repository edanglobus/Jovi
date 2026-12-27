// Error tracking port (ADR 0005). The app only knows `ErrorReporter` (platform/monitoring); the process
// itself also waits for open reports before it ends.
import type { ErrorReporter } from "../../platform/monitoring";

export interface ErrorTracker extends ErrorReporter {
  /** Waits for reports on their way, 2 seconds at most. Never throws. */
  flush(): Promise<void>;
}
