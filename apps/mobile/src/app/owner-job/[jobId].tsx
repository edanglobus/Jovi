import { useLocalSearchParams } from "expo-router";
import { OwnerJobPage } from "../../features/tech-job";

export default function OwnerJobRoute() {
  const { jobId, businessId } = useLocalSearchParams<{ jobId: string; businessId: string }>();
  return <OwnerJobPage key={`${businessId}.${jobId}`} businessId={businessId} jobId={jobId} />;
}
