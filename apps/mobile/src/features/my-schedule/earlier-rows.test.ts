// Spec: agent-os/specs/2026-12-23-0008-contact-ends-at-close (B433), "Phone"
import type { JobListItem } from "@jovi/shared";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { dropEarlierRow, earlierRowsKey } from "./earlier-rows";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const LEFT = "0193b6a0-7c00-7000-8000-0000000000d1";
const STAYS = "0193b6a0-7c00-7000-8000-0000000000d2";

const row = (id: string): JobListItem => ({
  id,
  businessId: BUSINESS,
  number: 1001,
  status: "arrived",
  urgent: false,
  jobType: { name: "House lockout", icon: "home" },
  customerId: "0193b6a0-7c00-7000-8000-0000000000f1",
  customerName: "Ann",
  address: "9 Elm St",
  techId: "0193b6a0-7c00-7000-8000-0000000000e1",
  techName: "Me",
  start: "2026-12-14T21:00:00.000Z",
  closedAt: null,
  amountCents: null,
  paymentMethod: null,
  unpaidInvoice: null,
});

it("Given a still-open job from before today, when its close or hand back is taken and the network is lost, then its row leaves My schedule, a read on its way does not bring it back, and other rows stay", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const queryKey = earlierRowsKey("ann", "2026-12-15T05:00:00.000Z");
  client.setQueryData(queryKey, [row(LEFT), row(STAYS)]);
  let answerOld: (rows: JobListItem[]) => void = () => undefined;
  const queryFn = vi
    .fn<() => Promise<JobListItem[]>>()
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          answerOld = resolve;
        }),
    )
    .mockRejectedValue(new Error("no network"));
  const page = new QueryObserver(client, { queryKey, queryFn, staleTime: 0 });
  const close = page.subscribe(() => undefined);
  const shown = () => page.getCurrentResult().data?.map((one) => one.id);

  await dropEarlierRow(client, BUSINESS, LEFT);
  const atOnce = shown();
  answerOld([row(LEFT), row(STAYS)]);
  await vi.waitFor(() => expect(page.getCurrentResult().isRefetchError).toBe(true));
  const later = shown();
  close();

  expect([atOnce, later]).toEqual([[STAYS], [STAYS]]);
  expect(queryFn).toHaveBeenCalledTimes(2);
});
