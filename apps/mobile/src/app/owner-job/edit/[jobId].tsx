import { useLocalSearchParams } from "expo-router";
import { OwnerJobEditScreen } from "../../../features/owner-job";

export default function OwnerJobEditRoute() {
  const { jobId, businessId } = useLocalSearchParams<{ jobId: string; businessId: string }>();
  return (
    <OwnerJobEditScreen key={`${businessId}.${jobId}`} businessId={businessId} jobId={jobId} />
  );
}
