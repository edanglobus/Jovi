// The job is made, but its offers did not go out (B79, B379): what the form keeps and says about it.
import { errorMessage, t } from "../../i18n";
import type { DispatchOutcome } from "./dispatch-flow";

export type OffersState =
  | { kind: "no_techs" }
  | { kind: "offline" }
  /** The words are ready to show. */
  | { kind: "failed"; message: string };

/** null: the answer is not about offers that did not go out. */
export function offersStateOf(outcome: DispatchOutcome): OffersState | null {
  switch (outcome.kind) {
    case "no_techs":
      return { kind: "no_techs" };
    case "offers_offline":
      return { kind: "offline" };
    case "offers_invalid":
      return { kind: "failed", message: outcome.message };
    case "offers_failed":
      return { kind: "failed", message: errorMessage(outcome.error) };
    default:
      return null;
  }
}

/** The words over the button. Try again sends only the offers, never a second job. */
export function offersNote(state: OffersState): { text: string; canRetry: boolean } {
  switch (state.kind) {
    case "no_techs":
      return { text: t("newJob.offers.noTechs"), canRetry: false };
    case "offline":
      return { text: t("newJob.offers.offline"), canRetry: true };
    case "failed":
      return { text: t("newJob.offers.failed", { message: state.message }), canRetry: true };
  }
}
