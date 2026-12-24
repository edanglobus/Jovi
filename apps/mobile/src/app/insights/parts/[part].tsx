import { useLocalSearchParams } from "expo-router";
import { InsightsPartScreen } from "../../../features/insights";

export default function InsightsPartRoute() {
  const { part, month } = useLocalSearchParams<{ part: string; month?: string }>();
  return <InsightsPartScreen part={part} month={month} />;
}
