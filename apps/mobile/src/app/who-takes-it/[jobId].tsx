import { useLocalSearchParams } from "expo-router";
import { WhoTakesItScreen } from "../../features/who-takes-it";

export default function WhoTakesItRoute() {
  const { jobId, businessId, change } = useLocalSearchParams<{
    jobId: string;
    businessId: string;
    change?: string;
  }>();
  return (
    <WhoTakesItScreen
      key={`${businessId}.${jobId}`}
      businessId={businessId}
      jobId={jobId}
      isChange={change === "yes"}
    />
  );
}
