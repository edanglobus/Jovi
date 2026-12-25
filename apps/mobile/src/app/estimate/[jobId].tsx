import { useLocalSearchParams } from "expo-router";
import { EstimateScreen } from "../../features/estimates";

export default function EstimateRoute() {
  const { jobId, businessId } = useLocalSearchParams<{ jobId: string; businessId: string }>();
  return <EstimateScreen key={`${businessId}.${jobId}`} businessId={businessId} jobId={jobId} />;
}
