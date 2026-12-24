import { useLocalSearchParams } from "expo-router";
import { TechScreen } from "../../../features/insights";

export default function InsightsTechRoute() {
  const { techId, month } = useLocalSearchParams<{ techId: string; month?: string }>();
  return <TechScreen techId={techId} month={month} />;
}
