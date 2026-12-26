// The location page opened from Me (B802): the same page as before the first On my way, to change the answer.
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Linking } from "react-native";
import { t } from "../../../i18n";
import { backOr } from "../../shell";
import { LocationDenied, LocationExplainer } from "../components/LocationViews";
import { Message } from "../components/Message";
import { phoneLocation } from "../hooks/phone-location";
import { useLocation } from "../hooks/use-location";

export function LocationScreen({ businessId }: { businessId: string }) {
  const { isRead, isOn, nameOf, saveAnswer } = useLocation();
  const client = useQueryClient();
  const [isAsking, setIsAsking] = useState(false);
  const [isDenied, setIsDenied] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const keep = async (shares: boolean) => {
    const isSaved = await saveAnswer(businessId, shares);
    void client.invalidateQueries({ queryKey: ["locationShared"] });
    if (!isSaved) setProblem(t("techJob.location.notSaved"));
    return isSaved;
  };
  const leave = () => backOr("/me");
  const answer = async (choice: "continue" | "not_now") => {
    if (isAsking) return;
    setIsAsking(true);
    setProblem(null);
    const isSaved = await keep(choice === "continue");
    const isRefused = isSaved && choice === "continue" && (await phoneLocation.ask()) === "denied";
    setIsAsking(false);
    if (isRefused) setIsDenied(true);
    else if (isSaved) leave();
  };
  const answerDenied = async (choice: "continue_without" | "open_settings") => {
    if (choice === "open_settings") {
      void Linking.openSettings();
      // Back from there, a "no" must not be the only button left: the yes stays, and Me shows what counts.
      return leave();
    }
    setIsDenied(false);
    if (await keep(false)) leave();
  };

  // A yes counts only for a business that asks.
  if (!isOn(businessId)) {
    return isRead ? (
      <Message title={t("techJob.location.notAsked")} />
    ) : (
      <Message title={t("techJob.loading")} />
    );
  }
  if (isDenied) return <LocationDenied onAnswer={(choice) => void answerDenied(choice)} />;
  return (
    <LocationExplainer
      business={nameOf(businessId)}
      busy={isAsking}
      problem={problem}
      onAnswer={(choice) => void answer(choice)}
    />
  );
}
