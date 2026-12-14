import { useLocalSearchParams } from "expo-router";
import { OfferScreen } from "../../features/tech-job";

export default function OfferRoute() {
  const { jobId, businessId } = useLocalSearchParams<{ jobId: string; businessId: string }>();
  return <OfferScreen key={`${businessId}.${jobId}`} businessId={businessId} jobId={jobId} />;
}
