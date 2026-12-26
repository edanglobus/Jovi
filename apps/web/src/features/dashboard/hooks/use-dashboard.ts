// Today's board and the day's schedule, asked again on each job change (Realtime, B122) and on a
// poll while the tab is visible: 4 s while the watch is not live, 60 s while live. Leaving the page
// stops the queries and the watch. While the board is empty, a one-job search on the same poll says
// whether the business has any job (B286, new owner home).
import { useQuery } from "@tanstack/react-query";
import { useBusinesses, useUserId } from "../../auth";
import { useOnline, useVisible, viewAllBusiness } from "../../ui";
import { codeOf, hasAnyJob, readBoard, readSchedule } from "../api";
import {
  canCreateHere,
  dashboardBusiness,
  dashboardView,
  isNewOwnerHome,
  scheduleView,
} from "../dashboard";
import { pollEvery } from "../live";
import { useLiveBoard } from "./use-live-board";

const failureOf = (error: unknown): string | null => (error ? (codeOf(error) ?? "internal") : null);

export function useDashboard() {
  const businesses = useBusinesses();
  const userId = useUserId();
  const businessId = dashboardBusiness(businesses);
  const visible = useVisible();
  const online = useOnline();
  const status = useLiveBoard(businessId, visible);

  const board = useQuery({
    queryKey: ["dashboard", "board", businessId],
    queryFn: () => readBoard(businessId as string),
    enabled: businessId !== null,
    refetchInterval: (query) =>
      pollEvery({ visible, status, errorCode: codeOf(query.state.error) }),
    staleTime: 0,
    // Names leave memory once the dashboard is off screen.
    gcTime: 0,
  });
  const day = board.data?.day;
  // By the board's day, so a new business day asks a new schedule.
  const schedule = useQuery({
    queryKey: ["dashboard", "schedule", businessId, day],
    queryFn: () => readSchedule(businessId as string, day as string),
    enabled: businessId !== null && day !== undefined,
    refetchInterval: (query) =>
      pollEvery({ visible, status, errorCode: codeOf(query.state.error) }),
    staleTime: 0,
    gcTime: 0,
  });

  const state = dashboardView({
    businessId,
    board: {
      isPending: board.isPending,
      data: board.data,
      errorCode: failureOf(board.error),
    },
    online,
  });
  // A hint only: pending or failed leaves the usual page, never an error.
  const anyJob = useQuery({
    queryKey: ["dashboard", "any-job", businessId],
    queryFn: () => hasAnyJob(businessId as string),
    enabled: state === "empty" && canCreateHere(businesses, businessId),
    refetchInterval: () => pollEvery({ visible, status, errorCode: codeOf(board.error) }),
    staleTime: 0,
    gcTime: 0,
  });
  const newOwner = isNewOwnerHome({
    state,
    businesses,
    businessId,
    anyJob: anyJob.status === "success" ? anyJob.data : undefined,
  });
  const retrySchedule = () => {
    if (day !== undefined) void schedule.refetch();
  };
  const actions = businessId === null ? [] : (businesses[businessId] ?? []);
  // Money picks its own business; its links help only when that is the one shown here.
  const money = viewAllBusiness(businesses, "balance.view_all") === businessId ? businessId : null;
  return {
    businessId,
    board: board.data,
    schedule: scheduleView({ data: schedule.data, errorCode: failureOf(schedule.error) }),
    state,
    newOwner,
    // Display only: the API checks every call.
    can: {
      assign: actions.includes("job.assign"),
      create: canCreateHere(businesses, businessId),
      /** Which jobs this person closes, by their status. */
      close: {
        canClose: actions.includes("job.close"),
        canSeeAll: actions.includes("job.view_all"),
      },
      /** Do it now (B764). */
      now: { actions, userId },
      money,
      settle: actions.includes("settlement.manage"),
    },
    retry: () => {
      void board.refetch();
      retrySchedule();
    },
    retrySchedule,
  };
}

export type DashboardData = ReturnType<typeof useDashboard>;
