// Spec: agent-os/specs/2026-12-28-1000-full-page-backgrounds
import { expect, it, vi } from "vitest";
import { createDayStore } from "./day-store";

const jobs = { toDo: 1, closed: 3 };

it("Given Today told its day, then the picture has its jobs and the part that is closed, and whoever listens hears it", () => {
  const store = createDayStore();
  const listener = vi.fn();
  const stop = store.subscribe(listener);

  store.tell({ jobs, hasMascot: false });
  stop();
  store.leave();

  expect(listener).toHaveBeenCalledTimes(1);
});

it("Given he already shows on Today, the jobs are not known, or Today closed, then he is not in the picture and the part that is closed stays", () => {
  const store = createDayStore();

  store.tell({ jobs, hasMascot: true });
  const already = store.day();
  store.tell({ jobs: null, hasMascot: false });
  const unknown = store.day();
  store.tell({ jobs, hasMascot: false });
  const known = store.day();
  store.leave();

  expect(known).toEqual({ jobs, share: 0.75 });
  expect([already, unknown, store.day()]).toEqual(Array(3).fill({ jobs: null, share: 0.75 }));
});
