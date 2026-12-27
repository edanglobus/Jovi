import { useLocalSearchParams } from "expo-router";
import { FixAmountScreen } from "../../../features/past-job";

export default function FixAmountRoute() {
  const { jobId, businessId } = useLocalSearchParams<{ jobId: string; businessId: string }>();
  return <FixAmountScreen key={`${businessId}.${jobId}`} businessId={businessId} jobId={jobId} />;
}
