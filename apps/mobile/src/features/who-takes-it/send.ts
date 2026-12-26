// The sheet's two calls (B377), one at a time: assign one tech, or offer to all free ones. The API
// decides; this sends, sorts the answers and says what a late one means.
// Spec: agent-os/specs/2026-12-23-1046-who-should-take-it
import {
  type ApiClient,
  type ApiResult,
  actionKeys,
  assignJob,
  refusedTechIds,
  sendOffers,
} from "@jovi/shared";
import type { QueryClient } from "@tanstack/react-query";
import { t } from "../../i18n";
import { failureText } from "./failure";

export interface PickedTech {
  id: string;
  name: string;
}

type Sending = { kind: "assign"; techId: string } | { kind: "offer" };

export interface SendState {
  /** The call on its way. */
  sending: Sending | null;
  /** The overlap question is open for this tech. */
  overlap: PickedTech | null;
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
  | { kind: "offer"; techIds: readonly string[] };

/** The job or the techs are not what the screens show, so they read again. */
const CHANGED = new Set([
  "job_not_open",
  "tech_busy",
  "no_techs",
  "validation_failed",
  "not_found",
  "permission_denied",
]);

export function createSendFlow(options: {
  call: ApiClient["call"];
  newKey: () => string;
  client: Pick<QueryClient, "invalidateQueries">;
  businessId: string;
  jobId: string;
  /** Names the job in a late alert. */
  jobTitle: () => string;
  /** It worked and the sheet is still open: say the text and close. */
  done: (text: string) => void;
  alert: (title: string, body: string) => void;
}) {
  const { businessId, jobId } = options;
  const listeners = new Set<() => void>();
  let state: SendState = {
    sending: null,
    overlap: null,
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
    const { tech, allowOverlap } = send;
    return options.call(assignJob, { params, body: { businessId, techId: tech.id, allowOverlap } });
  };

  const doneText = (send: Send) =>
    send.kind === "assign"
      ? t("whoTakesIt.assigned", { name: send.tech.name })
      : t("whoTakesIt.offered", { count: send.techIds.length });

  // The sheet is gone, so an alert says it. It names the job and never the tech.
  const lateFailure = (send: Send, code: string) => {
    const title = send.kind === "assign" ? "whoTakesIt.lateAssign" : "whoTakesIt.lateOffer";
    options.alert(t(title, { job: options.jobTitle() }), failureText(code));
  };

  const showFailure = (send: Send, error: { code: string; details?: Details }) => {
    if (send.kind === "assign" && error.code === "tech_busy") {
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

  async function run(send: Send): Promise<void> {
    if (state.sending || state.isDone) return;
    last = send;
    const sending: Sending =
      send.kind === "assign" ? { kind: "assign", techId: send.tech.id } : { kind: "offer" };
    set({ sending, overlap: null, failed: null });
    const result = await call(send);
    if (result.ok) {
      set({ sending: null, isDone: !hasLeft });
      readAgain();
      if (!hasLeft) options.done(doneText(send));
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
    async assignAnyway(): Promise<void> {
      if (state.overlap) await run({ kind: "assign", tech: state.overlap, allowOverlap: true });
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
