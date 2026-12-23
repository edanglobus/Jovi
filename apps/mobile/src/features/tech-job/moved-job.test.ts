// Spec: agent-os/specs/2026-12-23-0005-tech-job-details (B369, a late read after a move)
import type { Job, JobWork } from "@jovi/shared";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { dropHeldJob, keepHeld, showMovedJob } from "./moved-job";

const accepted: Job = {
  id: "0193b6a0-7c00-7000-8000-0000000000c1",
  businessId: "0193b6a0-7c00-7000-8000-00000000000a",
  customerId: "0193b6a0-7c00-7000-8000-0000000000f1",
  jobTypeId: "0193b6a0-7c00-7000-8000-0000000000e1",
  status: "accepted",
  techId: "0193b6a0-7c00-7000-8000-0000000000a1",
  address: "1 Main St",
  scheduledAt: null,
  urgent: false,
  quotedPriceCents: null,
  leadSource: null,
  notes: null,
  customFields: {},
  createdAt: "2026-12-14T03:00:00.000Z",
  number: 1001,
  stuck: false,
  durationMinutes: 60,
};
const onTheWay: Job = { ...accepted, status: "on_the_way" };
const readOf = (job: Job, customFieldList: JobWork["customFieldList"] = []) => ({
  value: {
    job,
    jobType: { name: "Car lockout", icon: "car" },
    customFieldList,
    customer: { name: "Dana", phone: "+15555550100", email: null },
  },
  saved: false,
});
type WorkRead = ReturnType<typeof readOf>;

it("Given a read is on its way, when a move succeeds first, then the older answer never replaces the new status, and the job is read again", async () => {
  const client = new QueryClient();
  const queryKey = ["jobWork", accepted.businessId, accepted.id, "ann"];
  client.setQueryData(queryKey, readOf(accepted));
  const answers: ((read: WorkRead) => void)[] = [];
  const queryFn = () => new Promise<WorkRead>((resolve) => answers.push(resolve));
  const page = new QueryObserver(client, { queryKey, queryFn, staleTime: 0 });
  const seen: (string | undefined)[] = [];
  const close = page.subscribe((result) => seen.push(result.data?.value.job.status));
  await vi.waitFor(() => expect(answers).toHaveLength(1));

  // Not awaited: it may wait for the second read, which answers below.
  const shown = showMovedJob(client, queryKey, onTheWay);
  await vi.waitFor(() => expect(answers).toHaveLength(2));
  const statusAfterMove = page.getCurrentResult().data?.value.job.status;
  seen.length = 0;
  answers[0]?.(readOf(accepted));
  await new Promise((resolve) => setTimeout(resolve, 10));
  const statusAfterLateRead = page.getCurrentResult().data?.value.job.status;
  answers[1]?.(readOf(onTheWay, [{ key: "make", label: "Car make", value: "Honda" }]));
  await shown;
  await vi.waitFor(() => expect(page.getCurrentResult().isFetching).toBe(false));
  close();

  expect(statusAfterMove).toBe("on_the_way");
  expect(statusAfterLateRead).toBe("on_the_way");
  expect(seen).not.toContain("accepted");
  expect(page.getCurrentResult().data?.value.customFieldList).toHaveLength(1);
});

it("Given a move succeeded and the read after it finds no network, when it answers the older saved copy, then the moved job stays", () => {
  const held = readOf(onTheWay);
  const savedCopy = { ...readOf(accepted), saved: true };

  const shown = keepHeld(held, savedCopy);

  expect(shown).toBe(held);
});

it("Given nothing is held, when the read finds no network, then the saved copy shows; a fresh answer always shows", () => {
  const savedCopy = { ...readOf(accepted), saved: true };
  const fresh = readOf(onTheWay);

  expect(keepHeld(undefined, savedCopy)).toBe(savedCopy);
  expect(keepHeld(readOf(accepted), fresh)).toBe(fresh);
});

// Spec: agent-os/specs/2026-12-23-0008-contact-ends-at-close (B433), "Phone"
it("Given a close was taken and the network is lost before the next read, when the job page shows, then no address, phone, name or notes show", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const queryKey = ["jobWork", accepted.businessId, accepted.id, "ann"];
  client.setQueryData(queryKey, readOf({ ...accepted, notes: "Gate code 1234" }));

  dropHeldJob(client, queryKey);
  const queryFn = async (): Promise<WorkRead> => {
    throw new Error("no network");
  };
  const page = new QueryObserver(client, { queryKey, queryFn });
  const close = page.subscribe(() => undefined);
  await vi.waitFor(() => expect(page.getCurrentResult().isError).toBe(true));
  const shown = page.getCurrentResult().data;
  close();

  expect(shown).toBeUndefined();
});

it("Given the job page is open under the close screen, when the close is taken, then the page drops the customer at once and a read on its way brings nothing back", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const queryKey = ["jobWork", accepted.businessId, accepted.id, "ann"];
  client.setQueryData(queryKey, readOf(accepted));
  let answerOld: (read: WorkRead) => void = () => undefined;
  const answers = [
    () =>
      new Promise<WorkRead>((resolve) => {
        answerOld = resolve;
      }),
    async (): Promise<WorkRead> => {
      throw new Error("no network");
    },
  ];
  const queryFn = () => answers.shift()?.() ?? Promise.reject(new Error("no network"));
  const page = new QueryObserver(client, { queryKey, queryFn });
  const close = page.subscribe(() => undefined);

  dropHeldJob(client, queryKey);
  const atOnce = page.getCurrentResult().data;
  answerOld(readOf(accepted));
  await vi.waitFor(() => expect(page.getCurrentResult().isError).toBe(true));
  const later = page.getCurrentResult().data;
  close();

  expect([atOnce, later]).toEqual([undefined, undefined]);
});
