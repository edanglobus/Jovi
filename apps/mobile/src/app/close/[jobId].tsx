import { useLocalSearchParams } from "expo-router";
import { CloseJobScreen } from "../../features/tech-job";

export default function CloseRoute() {
  const { jobId, businessId, mode } = useLocalSearchParams<{
    jobId: string;
    businessId: string;
    mode: string;
  }>();
  const closeMode = mode === "canceled" ? "canceled" : "done";
  return (
    <CloseJobScreen
      key={`${businessId}.${jobId}.${closeMode}`}
      businessId={businessId}
      jobId={jobId}
      mode={closeMode}
    />
  );
}
