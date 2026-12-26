// The location page opened from Me (B802): the same page as before the first On my way, to change the answer.
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Linking } from "react-native";
import { backOr } from "../../shell";
import { LocationDenied, LocationExplainer } from "../components/LocationViews";
import { phoneLocation } from "../hooks/phone-location";
import { useLocation } from "../hooks/use-location";

export function LocationScreen({ businessId }: { businessId: string }) {
  const { nameOf, saveAnswer } = useLocation();
  const client = useQueryClient();
  const [isAsking, setIsAsking] = useState(false);
  const [isDenied, setIsDenied] = useState(false);

  const keep = async (shares: boolean) => {
    await saveAnswer(businessId, shares);
    void client.invalidateQueries({ queryKey: ["locationShared"] });
  };
  const leave = () => backOr("/me");
  const answer = async (choice: "continue" | "not_now") => {
    if (isAsking) return;
    setIsAsking(true);
    await keep(choice === "continue");
    const isRefused = choice === "continue" && (await phoneLocation.ask()) === "denied";
    setIsAsking(false);
    if (isRefused) setIsDenied(true);
    else leave();
  };
  const answerDenied = async (choice: "continue_without" | "open_settings") => {
    if (choice === "open_settings") return void Linking.openSettings();
    await keep(false);
    leave();
  };

  if (isDenied) return <LocationDenied onAnswer={(choice) => void answerDenied(choice)} />;
  return (
    <LocationExplainer
      business={nameOf(businessId)}
      busy={isAsking}
      onAnswer={(choice) => void answer(choice)}
    />
  );
}
