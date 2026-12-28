// The two pages about the phone's location, over Today: a list has no page of its own to show them in.
import { Modal } from "react-native";
import type { useJobWork } from "../hooks/use-job-work";
import { LocationDenied, LocationExplainer } from "./LocationViews";

type Location = ReturnType<typeof useJobWork>["location"];

export function LocationQuestions({
  location,
  moving,
  onDismiss,
}: {
  location: Location;
  moving: boolean;
  /** iPhone: the page is gone, so another one can show. */
  onDismiss: () => void;
}) {
  const { view } = location;
  return (
    <Modal
      visible={view !== null}
      animationType="slide"
      onRequestClose={location.cancel}
      onDismiss={onDismiss}
    >
      {view?.kind === "explainer" ? (
        <LocationExplainer busy={moving} onAnswer={location.explainer} />
      ) : null}
      {view?.kind === "denied" ? <LocationDenied onAnswer={location.denied} /> : null}
    </Modal>
  );
}
