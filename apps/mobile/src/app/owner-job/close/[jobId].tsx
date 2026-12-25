import { useLocalSearchParams } from "expo-router";
import { OwnerJobCloseScreen } from "../../../features/owner-job";
import { CloseJobScreen } from "../../../features/tech-job";

export default function OwnerJobCloseRoute() {
  const { jobId, businessId } = useLocalSearchParams<{ jobId: string; businessId: string }>();
  return (
    <OwnerJobCloseScreen
      key={`${businessId}.${jobId}`}
      businessId={businessId}
      jobId={jobId}
      closePage={CloseJobScreen}
    />
  );
}
