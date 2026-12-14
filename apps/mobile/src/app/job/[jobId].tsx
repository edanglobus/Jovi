import { useLocalSearchParams } from "expo-router";
import { JobScreen } from "../../features/tech-job";

export default function JobRoute() {
  const { jobId, businessId } = useLocalSearchParams<{ jobId: string; businessId: string }>();
  return <JobScreen key={`${businessId}.${jobId}`} businessId={businessId} jobId={jobId} />;
}
