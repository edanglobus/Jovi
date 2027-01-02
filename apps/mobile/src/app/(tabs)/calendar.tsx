import { CalendarScreen } from "../../features/calendar";
import { jobRowRoute } from "../../features/job-routes";
import { jobRoute } from "../../features/tech-job";

export default function CalendarRoute() {
  return (
    <CalendarScreen
      jobRouteFor={(job, businessId, { userId, businesses }) =>
        jobRowRoute(job, businesses[businessId] ?? [], businessId, { userId, jobRoute })
      }
    />
  );
}
