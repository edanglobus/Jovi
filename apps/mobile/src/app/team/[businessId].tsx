import { useLocalSearchParams } from "expo-router";
import { useIsNewLook } from "../../features/appearance";
import { useBoards } from "../../features/board";
import { TeamScreen } from "../../features/team";

export default function TeamRoute() {
  const { businessId } = useLocalSearchParams<{ businessId: string }>();
  // Today's look of the page says nothing of the board, so it isn't read.
  const [board] = useBoards(useIsNewLook() ? [businessId] : []);
  return <TeamScreen key={businessId} businessId={businessId} board={board} />;
}
