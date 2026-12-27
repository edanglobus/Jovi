// Spec: agent-os/specs/2026-12-23-0040-web-customer-tech-panel (B469): the open job's row against its
// detail, by when each was read. No status here is done, so nothing is asked.
import type { JobDetail, JobListItem, JobStatus } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";
import { detailOf, job } from "../../../../test/jobs-page.fake";
import { useOpenJob } from "./use-open-job";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
beforeEach(() => {
  root = createRoot(document.createElement("div"));
});
afterEach(() => act(() => root.unmount()));

const row = job({ status: "arrived" }) as JobListItem;
const client = new QueryClient();

let shown: JobStatus | undefined;
type Reads = { listed: JobListItem; listedAt: number; status: JobStatus; readAt: number };
function Probe({ listed, listedAt, status, readAt }: Reads) {
  const detail = { ...(detailOf(row as never) as unknown as JobDetail), status };
  const view = { state: "ready", job: detail, readAt } as const;
  shown = useOpenJob(row.businessId, row.id, listed, listedAt, view, "America/Chicago")?.status;
  return null;
}

function statusOf(listed: JobListItem, listedAt: number, status: JobStatus, readAt: number) {
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <Probe {...{ listed, listedAt, status, readAt }} />
      </QueryClientProvider>,
    ),
  );
  return shown;
}

it("Given the row was read after the details and has another status, then the panel shows the row's", () => {
  const older = statusOf(row, 100, "on_the_way", 200);
  const newer = statusOf({ ...row, status: "canceled" }, 300, "on_the_way", 200);

  expect([older, newer]).toEqual(["on_the_way", "canceled"]);
});

it("Given more jobs were read but the row is the same one, then it is no newer than before", () => {
  const first = statusOf(row, 100, "canceled", 200);
  const afterMore = statusOf(row, 300, "canceled", 200);

  expect([first, afterMore]).toEqual(["canceled", "canceled"]);
});

// Spec: agent-os/specs/2026-12-25-2100-closed-early-near-addresses (B627)
const planned = "2027-01-05T16:00:00.000Z";
const closedAt = "2026-12-24T22:00:00.000Z";
const listed = { ...row, start: planned };
const closedDetail = {
  ...(detailOf(row as never) as unknown as JobDetail),
  status: "done",
  scheduledAt: planned,
  timeline: [{ fromStatus: "arrived", toStatus: "done", byName: "Dani", at: closedAt }],
} as JobDetail;
let open: JobListItem | undefined;
function Closed({ detail = closedDetail }: { detail?: JobDetail }) {
  const view = { state: "ready", job: detail, readAt: 200 } as const;
  open = useOpenJob(null, row.id, listed, 100, view, "America/Chicago");
  return null;
}

it("Given the job was just closed in its panel, before its planned day, then it stands at its close", () => {
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <Closed />
      </QueryClientProvider>,
    ),
  );

  expect(open).toMatchObject({ start: closedAt, plannedStart: planned, closedAt });
});

it("Given a job for now that waited for days, when it is closed in its panel, then it stands at its close and says no planned day (B883)", () => {
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <Closed detail={{ ...closedDetail, scheduledAt: null }} />
      </QueryClientProvider>,
    ),
  );

  expect(open?.start).toBe(closedAt);
  expect(open).not.toHaveProperty("plannedStart");
});
