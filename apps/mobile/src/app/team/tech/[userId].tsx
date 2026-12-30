import { useLocalSearchParams } from "expo-router";
import { useIsNewLook } from "../../../features/appearance";
import { useSignedIn } from "../../../features/auth";
import { useBoards } from "../../../features/board";
import { jobRowRoute, seesAll } from "../../../features/job-routes";
import { useTechMoney } from "../../../features/money";
import { TechScreen } from "../../../features/team";
import { jobRoute } from "../../../features/tech-job";

export default function TechRoute() {
  const { userId, businessId } = useLocalSearchParams<{ userId: string; businessId: string }>();
  const signedIn = useSignedIn();
  const actions = signedIn?.businesses[businessId] ?? [];
  const isNewLook = useIsNewLook();
  const [read] = useBoards(isNewLook ? [businessId] : []);
  const money = useTechMoney(businessId, isNewLook && actions.includes("balance.view_all"));
  const me = { userId: signedIn?.userId ?? "", jobRoute };
  return (
    <TechScreen
      key={`${businessId} ${userId}`}
      businessId={businessId}
      userId={userId}
      balanceOf={money}
      today={
        isNewLook && seesAll(actions)
          ? { read, jobRouteFor: (job) => jobRowRoute(job, actions, businessId, me) }
          : undefined
      }
    />
  );
}
