import { useLocalSearchParams } from "expo-router";
import { MyWeekScreen } from "../features/insights";

export default function MyWeekRoute() {
  const { businessId, day } = useLocalSearchParams<{ businessId?: string; day?: string }>();
  return <MyWeekScreen businessId={businessId ?? ""} day={day ?? null} />;
}
