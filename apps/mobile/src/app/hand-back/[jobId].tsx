import { useLocalSearchParams } from "expo-router";
import { HandBackScreen } from "../../features/tech-job";

export default function HandBackRoute() {
  const { jobId, businessId } = useLocalSearchParams<{ jobId: string; businessId: string }>();
  return <HandBackScreen key={`${businessId}.${jobId}`} businessId={businessId} jobId={jobId} />;
}
