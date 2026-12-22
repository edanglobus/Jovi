# Shape: a tech opens their own job from Jobs (B368)

Small fix from `agent-os/specs/2026-12-22-0900-ux-review` ("A tech opens their own job from Jobs").
A tech's tap on a row of the phone's Jobs tab opens nothing today. It should open the job page
(`/job/[jobId]`) when the job is theirs and open.

Touches: `apps/mobile/src/features/search`. No API route, table, text or design change.

## How

`jobRowRoute` (`search.ts`) decides where a row tap goes. After the owner and Past job rules it
gets one more: the row's tech is the signed-in person, the status is one of `activeJobStatuses`,
and they hold `job.update_status` in that business. That is what `getJobWork`, the job page's
read, asks for, so the tap opens only pages that load. The API still decides.

## Decisions (autopilot's, not Edan's words)

- An owner's tap is unchanged, on a job they hold themselves too: Owner job
- Someone with `job.view_all` but not `team.manage` opens the job page for their own active job;
  other open rows still open nothing
- A list read before the job moved to someone else can still show the row. The tap then opens the
  job page, which says the job is not theirs (404, as from a notification) and shows no customer
- `jobRoute` is passed in: the `tech-job` door loads React Native, so `search.ts` can't import it
