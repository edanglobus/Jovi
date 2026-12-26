import { useLocalSearchParams } from "expo-router";
import { ReturningCustomersScreen } from "../../features/insights";

export default function ReturningCustomersRoute() {
  const { month } = useLocalSearchParams<{ month?: string }>();
  return <ReturningCustomersScreen month={month} />;
}
