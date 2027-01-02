// Joins two features: a row on My schedule opens the tech's job screen (B88).
import { useRouter } from "expo-router";
import { MyScheduleScreen } from "../../features/my-schedule";
import { jobRoute } from "../../features/tech-job";

export default function MyScheduleRoute() {
  const router = useRouter();
  return (
    <MyScheduleScreen onOpenJob={(businessId, jobId) => router.push(jobRoute(businessId, jobId))} />
  );
}
