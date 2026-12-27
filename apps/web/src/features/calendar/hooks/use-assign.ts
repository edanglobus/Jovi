// Assign or move a job from the calendar (B147): the open drawer, the picked tech, the free
// techs query and the assign or move call. Words and choices come from assign.ts.
import { type Calendar, type CalendarJob, codeOf, type FreeTechs } from "@jovi/shared";
import { useMutation, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { personName } from "../../../i18n";
import { useBusinesses } from "../../auth";
import { jobTitle, type LateAssign, type LateFailure, useLateAssigns } from "../../jobs";
import { useReturnFocus, viewAllBusiness } from "../../ui";
import { assignTech, moveTech, readFreeTechs } from "../api";
import {
  anywayLabel,
  busyDialog,
  type DrawerKind,
  drawerKind,
  failureView,
  type PreviewBlock,
  previewBlock,
} from "../assign";
import { CALENDAR } from "../calendar";
import type { AssignDrawerProps, TechList } from "../components/AssignDrawer";
import type { TechBusyProps } from "../components/TechBusyDialog";

/** Free techs sit under the calendar's key, so a failed change asks both again. */
const FREE = "free-techs";
const ASSIGN_KEY = ["jobs", CALENDAR, "assign"];

/** What the calendar page shows of assign: which blocks open, the preview, drawer and check. */
export interface AssignView {
  opener: (job: CalendarJob) => (() => void) | undefined;
  /** Only for the Day grid (the Week has no tech columns). */
  preview: PreviewBlock | null;
  drawer: AssignDrawerProps | null;
  busy: TechBusyProps | null;
  /** A job's panel takes its place: the focus is that one's, not the pressed button's. */
  onReplace: () => void;
  /** Assigns and moves that failed after their drawer closed or moved to another job. */
  late: LateFailure[];
}

type Opened = { job: CalendarJob; kind: DrawerKind; businessId: string };
type Send = LateAssign & {
  kind: DrawerKind;
  techId: string;
  /** The tech's name, and the job with that tech: what the page says once it went through. */
  techName: string;
  sent: CalendarJob;
  allowOverlap: boolean;
};

/** Assign outside the calendar page (B346): the job whose drawer is open from the start. */
export interface AssignStart {
  job: CalendarJob;
  onClose: () => void;
  /** An assign or move went through, or failed because something changed. */
  onChanged: () => void;
  /** It failed after its drawer closed: the page says so. */
  onLate: (failure: { code: string | null; send: LateAssign }) => void;
}

/** An assign or move went through: `job` is the job with its new tech. */
export type OnSent = (sent: { businessId: string; job: CalendarJob; tech: string }) => void;

export function useAssign(
  calendar: Calendar | undefined,
  now: Date,
  onSent: OnSent,
  start?: AssignStart,
): AssignView {
  const businesses = useBusinesses();
  const businessId = viewAllBusiness(businesses);
  // Display only: the API checks `job.assign` on every call.
  const canAssign = businessId !== null && (businesses[businessId] ?? []).includes("job.assign");
  const client = useQueryClient();
  const [held, setOpened] = useState<Opened | null>(() => {
    const kind = start ? drawerKind(start.job.status) : null;
    return start && kind && businessId ? { job: start.job, kind, businessId } : null;
  });
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{ code: string | null; send: Send } | null>(null);
  // A business change (or a lost `job.assign`) closes the drawer for good: none of A's job
  // shows on B, and going back to A does not open it again.
  const opened = held && held.businessId === businessId && canAssign ? held : null;
  if (held && !opened) {
    setOpened(null);
    setPicked(null);
    setBusy(false);
    setFailure(null);
  }
  const jobId = opened?.job.id ?? null;

  const free = useQuery({
    queryKey: ["jobs", CALENDAR, businessId, FREE, jobId],
    queryFn: () => readFreeTechs(businessId as string, jobId as string),
    enabled: opened !== null,
    staleTime: 0,
    // Tech names leave memory once the drawer closes.
    gcTime: 0,
  });
  const techs = free.isSuccess ? free.data.techs : [];

  const reset = () => {
    setPicked(null);
    setBusy(false);
    setFailure(null);
  };
  const focus = useReturnFocus(jobId);
  const onReplace = () => {
    setOpened(null);
    reset();
  };
  const close = () => {
    focus.closing();
    onReplace();
    start?.onClose();
  };

  // An answer can come after the drawer closed or opened on another job: it acts only on its own.
  const openJob = useRef<string | null>(null);
  useEffect(() => {
    openJob.current = jobId;
    return () => {
      openJob.current = null;
    };
  }, [jobId]);
  const own = useLateAssigns(businessId, jobId);
  const addLate = start?.onLate ?? own.add;

  // The jobs with a call on its way. Set at once, before React shows the call as pending: two quick
  // presses send one call.
  const inFlight = useRef(new Set<string>());
  const change = useMutation({
    mutationKey: ASSIGN_KEY,
    onSettled: (_answer, _error, send) => {
      inFlight.current.delete(send.jobId);
    },
    mutationFn: (send: Send) =>
      (send.kind === "assign" ? assignTech : moveTech)(
        send.businessId,
        send.jobId,
        send.techId,
        send.allowOverlap,
      ),
    onSuccess: (_answer, send) => {
      if (send.jobId === openJob.current) close();
      // By job, so it closes only a drawer opened again on this one.
      else start?.onClose();
      // This job's drawer is closing: its list is not asked again. Another job's is.
      void client.invalidateQueries({
        queryKey: ["jobs"],
        predicate: ({ queryKey }) => queryKey[3] !== FREE || queryKey[4] !== send.jobId,
      });
      start?.onChanged();
      onSent({ businessId: send.businessId, job: send.sent, tech: send.techName });
    },
    onError: (error, send) => {
      const code = codeOf(error);
      const shown = send.jobId === openJob.current;
      if (shown && code === "tech_busy" && techs.some((tech) => tech.id === send.techId)) {
        // The check is about the tech that was sent, whoever is picked by now.
        setPicked(send.techId);
        setBusy(true);
        return;
      }
      if (shown) {
        setPicked(null);
        setBusy(false);
        setFailure({ code, send });
      } else addLate({ code, send });
      // Something changed: ask the tech list and the calendar again.
      void client.invalidateQueries({ queryKey: ["jobs"] });
      start?.onChanged();
    },
  });

  // Every waiting call, not only the last one: two jobs can wait at once.
  const waiting = useMutationState({
    filters: { mutationKey: ASSIGN_KEY, status: "pending" },
    select: (mutation) => (mutation.state.variables as Send).jobId,
  });

  /** The one way a call goes out; Assign, Anyway and Try again all use it. */
  const fire = (call: Send) => {
    if (inFlight.current.has(call.jobId) || waiting.includes(call.jobId)) return;
    inFlight.current.add(call.jobId);
    setFailure(null);
    change.mutate(call);
  };

  const send = (allowOverlap: boolean) => {
    const tech = techs.find((one) => one.id === picked);
    if (!opened || !tech || !free.data) return;
    fire({
      kind: opened.kind,
      businessId: opened.businessId,
      jobId: opened.job.id,
      jobTitle: jobTitle({ number: free.data.job.number, jobType: opened.job.jobType }),
      techId: tech.id,
      techName: tech.name,
      // A tech holds it now, so the next change is a move, whatever the calendar still holds.
      sent: { ...opened.job, status: "accepted", techId: tech.id },
      allowOverlap,
    });
  };

  const opener = (job: CalendarJob) => {
    const kind = drawerKind(job.status);
    if (!canAssign || kind === null || businessId === null) return undefined;
    return () => {
      reset();
      focus.remember(job.id);
      setOpened({ job, kind, businessId });
    };
  };

  const { late } = own;
  if (!opened) return { opener, onReplace, late, preview: null, drawer: null, busy: null };
  return {
    opener,
    onReplace,
    late,
    ...openView({
      opened,
      calendar,
      now,
      free,
      picked,
      busy,
      failure,
      sending: waiting.includes(opened.job.id),
      actions: {
        pick: (techId) => {
          setPicked(techId);
          setBusy(false);
          setFailure(null);
        },
        pickAnother: () => {
          setBusy(false);
          setPicked(null);
        },
        send,
        retry: fire,
        close,
        returnTo: focus.returnTo,
      },
    }),
  };
}

/** The open drawer and its Tech busy check, from the hook's state. Plain, no hooks. */
function openView(input: {
  opened: Opened;
  calendar: Calendar | undefined;
  now: Date;
  free: { data?: FreeTechs; isSuccess: boolean; isError: boolean; refetch: () => unknown };
  picked: string | null;
  busy: boolean;
  failure: { code: string | null; send: Send } | null;
  sending: boolean;
  actions: {
    pick: (techId: string) => void;
    pickAnother: () => void;
    send: (allowOverlap: boolean) => void;
    retry: (send: Send) => void;
    close: () => void;
    returnTo: () => HTMLElement | null;
  };
}): Omit<AssignView, "opener" | "onReplace" | "late"> {
  const { opened, calendar, free, failure, actions } = input;
  // The calendar's newest copy of the job, else the one clicked.
  const job = calendar?.jobs.find((one) => one.id === opened.job.id) ?? opened.job;
  const timeZone = calendar?.timeZone ?? free.data?.timeZone ?? "UTC";
  const jobs = calendar?.jobs ?? [];
  const techs = free.isSuccess && free.data ? free.data.techs : [];
  const pickedTech = techs.find((tech) => tech.id === input.picked);
  const holder = calendar?.techs.find((tech) => tech.id === job.techId);
  const onDay = calendar?.days === 1 && calendar.jobs.some((one) => one.id === job.id);
  return {
    preview: pickedTech && calendar && onDay ? previewBlock(job, pickedTech, calendar) : null,
    drawer: {
      job,
      kind: opened.kind,
      timeZone,
      now: input.now,
      jobs,
      holder: holder ? personName(holder.name) : null,
      header: free.isSuccess && free.data ? free.data.job : null,
      list: techList(free),
      picked: input.picked,
      failure: failureView(failure, actions.retry),
      sending: input.sending,
      onPick: actions.pick,
      onSend: () => actions.send(false),
      onClose: actions.close,
      returnTo: actions.returnTo,
    },
    busy:
      input.busy && pickedTech
        ? {
            dialog: busyDialog({ tech: pickedTech, techs, job, timeZone, jobs }),
            anyway: anywayLabel(opened.kind, pickedTech.name),
            sending: input.sending,
            onPickAnother: actions.pickAnother,
            onPickFree: actions.pick,
            onAnyway: () => actions.send(true),
          }
        : null,
  };
}

/** The tech list's state: the API's rows, a failure with Try again, or loading. */
function techList(free: {
  data?: FreeTechs;
  isSuccess: boolean;
  isError: boolean;
  refetch: () => unknown;
}): TechList {
  if (free.isSuccess && free.data) return { state: "ready", techs: free.data.techs };
  if (free.isError) return { state: "error", onRetry: () => void free.refetch() };
  return { state: "loading" };
}
