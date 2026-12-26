import { useLocalSearchParams } from "expo-router";
import { InvoiceScreen } from "../../features/invoices";

export default function InvoiceRoute() {
  const { jobId, businessId } = useLocalSearchParams<{ jobId: string; businessId: string }>();
  return <InvoiceScreen key={`${businessId}.${jobId}`} businessId={businessId} jobId={jobId} />;
}
