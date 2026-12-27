// The sheet's calls (B377, B786), one at a time: assign one tech, offer to all free ones, or move a job
// a tech holds. The API decides; this sends, sorts the answers and says what a late one means.
// Spec: agent-os/specs/2026-12-23-1046-who-should-take-it
import {
  type ApiClient,
  type ApiResult,
  actionKeys,
  assignJob,
  refusedTechIds,
  sendOffers,
  takeBackJob,
} from "@jovi/shared";
import type { QueryClient } from "@tanstack/react-query";
import { t } from "../../i18n";
import { failureText } from "./failure";
import { type Holder, moveCheck } from "./read";

export interface PickedTech {
  id: string;
  name: string;
}

type Sending = { kind: "assign" | "move"; techId: string } | { kind: "offer" | "takeBack" };

/** What waits for a yes: a job taken from someone who is driving or at the door, or left with no tech (B786). */
export type Asking = ({ kind: "move"; tech: PickedTech } | { kind: "takeBack" }) & From;

/** Who had the job when the person pressed: a yes is good for that only (B789). */
interface From {
  from: Holder | null;
}

export interface SendState {
  /** The call on its way. */
  sending: Sending | null;
  /** The overlap question is open for this tech. */
  overlap: PickedTech | null;
  asking: Asking | null;
  /** Techs an offer was refused for (400 `techIds.<n>`): marked, and left out of the next one. */
  refused: readonly string[];
  /** The last call's error code. */
  failed: string | null;
  /** It worked and the sheet is closing: a fast second tap must send nothing. */
  isDone: boolean;
}

type Details = Parameters<typeof refusedTechIds>[0];

type Send =
  | { kind: "assign"; tech: PickedTech; allowOverlap: boolean }
  | ({ kind: "move"; tech: PickedTech; allowOverlap: boolean } & From)
  | ({ kind: "takeBack" } & From)
  | { kind: "offer"; techIds: readonly string[] };

/** The job or the techs are not what the screens show, so they read again. */
const CHANGED = new Set([
  "job_not_open",
  "illegal_status_change",
  "tech_busy",
  "no_techs",
  "validation_failed",
  "not_found",
  "permission_denied",
]);

const LATE_TITLES = {
  assign: "whoTakesIt.lateAssign",
  offer: "whoTakesIt.lateOffer",
  move: "whoTakesIt.lateMove",
  takeBack: "whoTakesIt.lateMove",
} as const;

export function createSendFlow(options: {
  call: ApiClient["call"];
  newKey: () => string;
  client: Pick<QueryClient, "invalidateQueries">;
  businessId: string;
  jobId: string;
  /** Who has the job, as the sheet shows it. */
  holder: () => Holder | null;
  /** Reads that again: the tech may be on the way by now (B786). Null: no answer, so the move itself says so. */
  readHolder: () => Promise<Holder | null>;
  /** Names the job in a late alert. */
  jobTitle: () => string;
  /** It worked and the sheet is still open: say the text and close. */
  done: (text: string) => void;
  /** Before that: the one tech who has the job now, or null. */
  sentTo?: (tech: PickedTech | null) => void;
  alert: (title: string, body: string) => void;
}) {
  const { businessId, jobId } = options;
  const listeners = new Set<() => void>();
  let state: SendState = {
    sending: null,
    overlap: null,
    asking: null,
    refused: [],
    failed: null,
    isDone: false,
  };
  let last: Send | null = null;
  let hasLeft = false;
  // One Idempotency-Key per offer to these techs, kept until it worked (B698).
  const keys = actionKeys(options.newKey);

  const set = (next: Partial<SendState>) => {
    state = { ...state, ...next };
    for (const listener of listeners) listener();
  };

  // No key: every screen that shows this job reads again, without this feature knowing them.
  const readAgain = () => void options.client.invalidateQueries();

  const call = async (send: Send): Promise<ApiResult<unknown>> => {
    const params = { jobId };
    if (send.kind === "offer") {
      const techs = [...send.techIds].sort();
      const body = { businessId, techIds: [...send.techIds] };
      const idempotencyKey = keys.keyFor(techs);
      const result = await options.call(sendOffers, { params, body, idempotencyKey });
      if (result.ok) keys.done(techs);
      return result;
    }
    if (send.kind === "takeBack") {
      return options.call(takeBackJob, { params, body: { businessId, allowOverlap: false } });
    }
    const { tech, allowOverlap } = send;
    const body = { businessId, techId: tech.id, allowOverlap };
    return options.call(send.kind === "move" ? takeBackJob : assignJob, { params, body });
  };

  const doneText = (send: Send) => {
    if (send.kind === "offer") return t("whoTakesIt.offered", { count: send.techIds.length });
    if (send.kind === "takeBack") return t("whoTakesIt.takenBack");
    const words = send.kind === "move" ? "whoTakesIt.moved" : "whoTakesIt.assigned";
    return t(words, { name: send.tech.name });
  };

  // The sheet is gone, so an alert says it. It names the job and never the tech.
  const lateFailure = (send: Send, code: string) => {
    options.alert(t(LATE_TITLES[send.kind], { job: options.jobTitle() }), failureText(code));
  };

  const showFailure = (send: Send, error: { code: string; details?: Details }) => {
    if ("tech" in send && error.code === "tech_busy") {
      set({ sending: null, overlap: send.tech });
      return;
    }
    const refused = send.kind === "offer" ? refusedTechIds(error.details, send.techIds) : [];
    set({ sending: null, failed: error.code, refused: [...state.refused, ...refused] });
  };

  const onFailure = (send: Send, error: { code: string; details?: Details }) => {
    // The person logged out: an alert would show on Welcome or to the next person (B697).
    if (error.code === "session_ended") return set({ sending: null });
    if (hasLeft) lateFailure(send, error.code);
    else showFailure(send, error);
    if (CHANGED.has(error.code)) readAgain();
  };

  /** False: the job is not as the list showed it, so a move waits for a yes or stops. */
  async function isStillOn(send: Send): Promise<boolean> {
    if (send.kind !== "move" && send.kind !== "takeBack") return true;
    const now = await options.readHolder();
    const check = now ? moveCheck(send.from, now) : "go";
    if (check === "go") return true;
    if (hasLeft || check === "changed") onFailure(send, { code: "illegal_status_change" });
    else set({ sending: null, asking: { ...send, from: now } });
    return false;
  }

  async function run(send: Send): Promise<void> {
    if (state.sending || state.isDone) return;
    last = send;
    const sending: Sending =
      "tech" in send ? { kind: send.kind, techId: send.tech.id } : { kind: send.kind };
    set({ sending, overlap: null, asking: null, failed: null });
    if (!(await isStillOn(send))) return;
    const result = await call(send);
    if (result.ok) {
      set({ sending: null, isDone: !hasLeft });
      readAgain();
      if (hasLeft) return;
      options.sentTo?.("tech" in send ? send.tech : null);
      options.done(doneText(send));
      return;
    }
    onFailure(send, result.error);
  }

  return {
    state: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    assign: (tech: PickedTech) => run({ kind: "assign", tech, allowOverlap: false }),
    /** `asks`: someone is on the way or at the door, so the person says yes first. */
    async move(tech: PickedTech, asks: boolean): Promise<void> {
      const move = { kind: "move" as const, tech, from: options.holder() };
      if (asks) set({ asking: move });
      else await run({ ...move, allowOverlap: false });
    },
    /** To no tech: always asks first. */
    takeBack: () => set({ asking: { kind: "takeBack", from: options.holder() } }),
    keepTech: () => set({ asking: null }),
    async goOn(): Promise<void> {
      const { asking } = state;
      if (!asking) return;
      await run(asking.kind === "move" ? { ...asking, allowOverlap: false } : asking);
    },
    async assignAnyway(): Promise<void> {
      const { overlap: tech } = state;
      if (!tech) return;
      const again = { tech, allowOverlap: true };
      await run(last?.kind === "move" ? { ...last, ...again } : { kind: "assign", ...again });
    },
    pickAnother: () => set({ overlap: null }),
    offer: (techIds: readonly string[]) => run({ kind: "offer", techIds }),
    async tryAgain(): Promise<void> {
      if (last) await run(last);
    },
    /** The sheet is on screen. React can close and open it again with this same flow. */
    open() {
      hasLeft = false;
      if (state.isDone) set({ isDone: false });
    },
    /** The sheet was swiped away; a call on its way goes on. */
    leave() {
      hasLeft = true;
    },
  };
}

export type SendFlow = ReturnType<typeof createSendFlow>;
