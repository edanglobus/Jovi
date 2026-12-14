import { useSignedIn } from "../../features/auth";
import { boardBusinesses, OwnerBoards } from "../../features/board";
import { NewJobButton } from "../../features/new-job";
import { TabScreen } from "../../features/shell";
import { acceptsJobs, OutboxBar, TechOffers } from "../../features/tech-job";

export default function TodayTab() {
  const signedIn = useSignedIn();
  const boards = signedIn ? boardBusinesses(signedIn.businesses) : [];
  const offers = signedIn ? acceptsJobs(signedIn.businesses) : false;
  // Someone who sees every job gets the board (B20); a tech's offers show below it, or alone.
  const content =
    boards.length > 0 ? (
      <OwnerBoards businessIds={boards}>{offers ? <TechOffers /> : null}</OwnerBoards>
    ) : offers ? (
      <TechOffers />
    ) : null;
  // Closes saved offline (B28) show on top. No content keeps the "coming soon" state.
  return (
    <TabScreen tab="today" action={<NewJobButton />}>
      {content ? (
        <>
          <OutboxBar />
          {content}
        </>
      ) : undefined}
    </TabScreen>
  );
}
