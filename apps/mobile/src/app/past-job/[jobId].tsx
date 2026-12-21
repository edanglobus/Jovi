import { useLocalSearchParams } from "expo-router";
import { PastJobScreen } from "../../features/past-job";

export default function PastJobRoute() {
  const { jobId, businessId } = useLocalSearchParams<{ jobId: string; businessId: string }>();
  return <PastJobScreen key={`${businessId}.${jobId}`} businessId={businessId} jobId={jobId} />;
}
