import { useLocalSearchParams } from "expo-router";
import { OwnerJobScreen } from "../../features/owner-job";

export default function OwnerJobRoute() {
  const { jobId, businessId } = useLocalSearchParams<{ jobId: string; businessId: string }>();
  return <OwnerJobScreen key={`${businessId}.${jobId}`} businessId={businessId} jobId={jobId} />;
}
